PROJECT_ID  := ssh01
SERVICE     := daily-report-system
REGION      := asia-northeast3
IMAGE       := gcr.io/$(PROJECT_ID)/$(SERVICE)
TAG         ?= $(shell git rev-parse --short HEAD)

.PHONY: dev build push deploy ci lint tsc test setup-subpackage

# ── 로컬 개발 ──────────────────────────────────────────────
dev:
	npm run dev

# ── CI 검사 ────────────────────────────────────────────────
lint:
	npm run lint

tsc:
	npm run tsc

test:
	npm run test

ci: lint tsc test

# ── Docker ─────────────────────────────────────────────────
build:
	docker build -t $(IMAGE):$(TAG) -t $(IMAGE):latest .

push: build
	docker push $(IMAGE):$(TAG)
	docker push $(IMAGE):latest

# ── Cloud Run 배포 ─────────────────────────────────────────
deploy: push
	gcloud run deploy $(SERVICE) \
		--image $(IMAGE):$(TAG) \
		--project $(PROJECT_ID) \
		--region $(REGION) \
		--platform managed \
		--allow-unauthenticated \
		--port 8080 \
		--memory 512Mi \
		--cpu 1 \
		--min-instances 0 \
		--max-instances 3

# ── 서브패키지 husky 연결 ─────────────────────────────────
# 사용법: make setup-subpackage SUBDIR=packages/api
setup-subpackage:
	@[ -n "$(SUBDIR)" ] || (echo "❌ SUBDIR 을 지정하세요. 예: make setup-subpackage SUBDIR=packages/api" && exit 1)
	sh scripts/setup-subpackage.sh $(SUBDIR)

# ── 이미지 태그 확인 ───────────────────────────────────────
image-tag:
	@echo $(IMAGE):$(TAG)
