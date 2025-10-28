# -----------------------------
# Project & Docker Configuration
# -----------------------------
DOCKER_IMAGE_NAME ?= investor-portal-backend
DOCKER_CONTAINER_NAME ?= investor-portal-backend

# Default values
DEFAULT_TAG := latest
DEFAULT_NEXT_PUBLIC_ENV_NAME := staging

# GitHub SHA for IMAGE_TAG if running in Actions
IMAGE_TAG ?= $(or $(GITHUB_SHA),$(DEFAULT_TAG))
NEXT_PUBLIC_ENV_NAME ?= $(DEFAULT_NEXT_PUBLIC_ENV_NAME)

# AWS ECR
ECR_REGISTRY ?= 074643188723.dkr.ecr.us-east-1.amazonaws.com

# Full image path
FULL_IMAGE := $(ECR_REGISTRY)/$(DOCKER_IMAGE_NAME):$(IMAGE_TAG)

# -----------------------------
# Flags
# -----------------------------
RUN_REAL_TESTS ?= false

# -----------------------------
# Targets
# -----------------------------

get-deps:
	npm ci --ignore-scripts

test:
ifeq ($(RUN_REAL_TESTS),true)
	@echo "🔍 Running real test cases..."
	npm run test
else
	@echo "🔍 Running dummy test cases..."
	@echo "✅ No real tests yet — placeholder for future tests."
endif

build:
	@echo "🏗️ Running dummy build step..."
	@echo "✅ No build artifacts yet — placeholder for future build process."

docker-build:
	docker buildx create --use --name builder || true
	docker buildx build --platform linux/amd64 \
		--build-arg NODE_ENV=$(NEXT_PUBLIC_ENV_NAME) \
		-t $(DOCKER_IMAGE_NAME):$(IMAGE_TAG) .

docker-build-push:
	docker buildx create --use --name builder || true
	docker buildx build --platform linux/amd64 \
		--build-arg NODE_ENV=$(NEXT_PUBLIC_ENV_NAME) \
		-t $(FULL_IMAGE) --push .

docker-run:
	docker run -d --name $(DOCKER_CONTAINER_NAME) -p 8080:8080 $(DOCKER_IMAGE_NAME):$(IMAGE_TAG)

docker-clean:
	docker stop $(DOCKER_CONTAINER_NAME) || true
	docker rm $(DOCKER_CONTAINER_NAME) || true

clean:
	rm -rf node_modules coverage dist temp-values.yaml

# -----------------------------
# Helpers
# -----------------------------
print-image:
	@echo $(FULL_IMAGE)

generate-temp-values:
	@echo "Generating temp-values.yaml..."
	@IMAGE=$(FULL_IMAGE); \
	echo "image:" > temp-values.yaml; \
	echo "  repository: $${IMAGE%:*}" >> temp-values.yaml; \
	echo "  tag: $${IMAGE##*:}" >> temp-values.yaml; \
	echo "portal:" >> temp-values.yaml; \
	echo "  name: $(DOCKER_IMAGE_NAME)" >> temp-values.yaml; \
	echo "  color: blue" >> temp-values.yaml; \
	echo "  isPrimary: true" >> temp-values.yaml; \
	echo "✅ temp-values.yaml generated."
