# Mini Kubernetes Deployment Project

This project demonstrates a full DevOps-style Kubernetes delivery flow using:
- Deployment
- Service
- ConfigMap
- Secret
- HPA
- Ingress
- Monitoring (Prometheus + Grafana)
- CI/CD deployment with GitHub Actions

## Project Structure

```text
mini-kubernetes-deployment-project/
  app/
    src/index.js
    Dockerfile
    package.json
  k8s/
    namespace.yaml
    configmap.yaml
    secret.yaml
    deployment.yaml
    service.yaml
    hpa.yaml
    ingress.yaml
  monitoring/
    prometheus-values.yaml
    servicemonitor.yaml
  .github/workflows/
    deploy.yaml
```

## App Endpoints

- `/` basic Task Tracker web app (frontend + backend in one service)
- `/api` app payload (includes ConfigMap and Secret status)
- `/api/tasks` list/create task APIs
- `/api/tasks/:id/toggle` toggle task completion
- `/api/tasks/:id` delete task
- `/health` health check for probes
- `/metrics` Prometheus metrics

## Prerequisites

- Docker
- kubectl
- Helm 3
- Minikube (local) or EKS cluster
- GitHub repo with Actions enabled (for CI/CD)

## Run Locally on Minikube

1. Start Minikube and required addons:

```bash
minikube start
minikube addons enable ingress
minikube addons enable metrics-server
```

2. Build and push image (example with Docker Hub):

```bash
cd app
docker build -t <your-docker-user>/mini-k8s-app:latest .
docker push <your-docker-user>/mini-k8s-app:latest
cd ..
```

3. Update image in deployment manifest:

```bash
sed -i '' 's|ghcr.io/your-org/mini-k8s-app:latest|<your-docker-user>/mini-k8s-app:latest|g' k8s/deployment.yaml
```

4. Deploy Kubernetes resources:

```bash
kubectl apply -f k8s/namespace.yaml
kubectl apply -f k8s/configmap.yaml
kubectl apply -f k8s/secret.yaml
kubectl apply -f k8s/deployment.yaml
kubectl apply -f k8s/service.yaml
kubectl apply -f k8s/hpa.yaml
kubectl apply -f k8s/ingress.yaml
```

5. Test ingress:

```bash
kubectl get ingress -n mini-k8s
minikube ip
```

Add to `/etc/hosts`:

```text
<MINIKUBE_IP> mini-k8s.local
```

Then open:

```text
http://mini-k8s.local/
```

## Install Monitoring (Prometheus + Grafana)

1. Add Helm repo and install stack:

```bash
helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
helm repo update
helm upgrade --install kube-prometheus-stack prometheus-community/kube-prometheus-stack \
  -n monitoring --create-namespace \
  -f monitoring/prometheus-values.yaml
```

2. Apply ServiceMonitor for app metrics:

```bash
kubectl apply -f monitoring/servicemonitor.yaml
```

3. Access Grafana:

```bash
kubectl -n monitoring get svc kube-prometheus-stack-grafana
```

Default credentials (from `monitoring/prometheus-values.yaml`):
- username: `admin`
- password: `admin1234`

## HPA Check

```bash
kubectl get hpa -n mini-k8s -w
```

## CI/CD (GitHub Actions)

Workflow file: `.github/workflows/deploy.yaml`

On push to `main`, it:
1. Builds and pushes app image to GHCR
2. Uses kubeconfig from GitHub secret
3. Applies K8s manifests
4. Updates deployment image to current commit SHA
5. Waits for rollout success

### Required GitHub Secrets

- `KUBE_CONFIG_DATA`: base64 of kubeconfig file
- `APP_SECRET_TOKEN`: application secret value (optional but recommended)

Create base64 kubeconfig:

```bash
base64 < ~/.kube/config | tr -d '\n'
```

## EKS Notes

- Ensure ingress controller is installed (NGINX or AWS Load Balancer Controller)
- Update `ingressClassName` in `k8s/ingress.yaml` to match your ingress class
- Ensure worker nodes can pull image from GHCR (or use ECR if preferred)
