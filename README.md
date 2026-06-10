# 💬 Chat App — Kubernetes Deployment Guide

## Project Structure
```
chat-app/
├── backend/
│   ├── server.js          # Node.js + Express + Socket.io
│   ├── package.json
│   └── Dockerfile
├── frontend/
│   ├── src/main.jsx       # React Chat UI
│   ├── package.json
│   ├── nginx.conf
│   └── Dockerfile
└── k8s/
    ├── configmaps/
    │   └── chat-configmap.yaml      # Non-sensitive config
    ├── secrets/
    │   └── chat-secret.yaml         # Passwords, tokens
    ├── statefulsets/
    │   ├── persistent-volumes.yaml  # PV for manual storage
    │   ├── mongodb-statefulset.yaml # MongoDB + PVC + Headless Service
    │   └── redis-statefulset.yaml   # Redis + PVC + Headless Service
    ├── deployments/
    │   ├── backend-deployment.yaml  # Node.js API
    │   └── frontend-deployment.yaml # React App
    └── ingress/
        └── chat-ingress.yaml        # Traffic routing
```

---

## Concepts Used

| File | Concept Learned |
|------|----------------|
| `chat-configmap.yaml` | ConfigMap — non-sensitive env vars |
| `chat-secret.yaml` | Secret — sensitive data (base64) |
| `mongodb-statefulset.yaml` | StatefulSet + PVC + Headless Service |
| `redis-statefulset.yaml` | StatefulSet + PVC + Pub/Sub |
| `backend-deployment.yaml` | Deployment + Health Probes + Resource Limits |
| `chat-ingress.yaml` | Ingress + WebSocket routing |

---

## Step-by-Step Deployment

### Step 1 — Build & Push Docker Images
```bash
# Backend
cd backend
docker build -t your-registry/chat-backend:latest .
docker push your-registry/chat-backend:latest

# Frontend
cd frontend
docker build -t your-registry/chat-frontend:latest .
docker push your-registry/chat-frontend:latest
```

### Step 2 — Apply ConfigMap and Secrets First
```bash
# Always apply config before deployments
kubectl apply -f k8s/configmaps/chat-configmap.yaml
kubectl apply -f k8s/secrets/chat-secret.yaml

# Verify
kubectl get configmap chat-config
kubectl get secret chat-secret
```

### Step 3 — Create Persistent Volumes
```bash
kubectl apply -f k8s/statefulsets/persistent-volumes.yaml

# Verify
kubectl get pv
```

### Step 4 — Deploy StatefulSets (MongoDB + Redis)
```bash
kubectl apply -f k8s/statefulsets/mongodb-statefulset.yaml
kubectl apply -f k8s/statefulsets/redis-statefulset.yaml

# Wait for pods to be ready
kubectl get pods -w

# Verify PVCs are created and bound
kubectl get pvc
# Should see: data-mongo-0 and data-redis-0 — both Bound
```

### Step 5 — Deploy Backend and Frontend
```bash
kubectl apply -f k8s/deployments/backend-deployment.yaml
kubectl apply -f k8s/deployments/frontend-deployment.yaml

# Verify
kubectl get deployments
kubectl get pods
```

### Step 6 — Apply Ingress
```bash
# Change domain in chat-ingress.yaml first!
kubectl apply -f k8s/ingress/chat-ingress.yaml

# Verify
kubectl get ingress
```

---

## Verify Everything is Working

```bash
# 1. All pods running?
kubectl get pods

# 2. PVCs bound?
kubectl get pvc

# 3. Services exist?
kubectl get services

# 4. Ingress configured?
kubectl get ingress

# 5. Check backend logs
kubectl logs -l app=chat-backend

# 6. Check MongoDB logs
kubectl logs mongo-0

# 7. Check Redis logs
kubectl logs redis-0
```

---

## How the App Works in K8s

```
User Browser
     ↓ HTTP/WebSocket
Ingress (nginx) — chat.yourdomain.com
     ↓ /          ↓ /api  ↓ /socket.io
  Frontend      Backend    Backend
  (React)       (Node.js)  (Socket.io)
                    ↓           ↓
              MongoDB-0      Redis-0
              (messages)   (pub/sub)
              data-mongo-0  data-redis-0
              (PVC 10Gi)    (PVC 5Gi)
```

**Multi-pod message flow:**
```
User A → Pod 1 → Redis Publish → Redis Subscribe → Pod 2 → User B
                                                  → Pod 1 → User A
```
This is why Redis Pub/Sub is important — all backend pods get all messages!

---

## Useful Debugging Commands

```bash
# Enter MongoDB pod
kubectl exec -it mongo-0 -- mongosh

# Enter Redis pod
kubectl exec -it redis-0 -- redis-cli

# See backend env vars (verify ConfigMap/Secret working)
kubectl exec -it <backend-pod> -- env | grep MONGO

# Watch pod events
kubectl describe pod <pod-name>

# Previous pod logs (after crash)
kubectl logs <pod-name> --previous
```

---

## Scale the App

```bash
# Scale backend to 5 replicas (stateless — easy!)
kubectl scale deployment chat-backend --replicas=5

# Scale frontend
kubectl scale deployment chat-frontend --replicas=3

# MongoDB scaling needs more planning (replica sets)
# Don't just increase replicas for MongoDB without proper config
```
