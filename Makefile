.PHONY: help web-start web-build web-lint web-start-prod web-db-migrate mobile-run mobile-build mobile-analyze mobile-test

help:
	@echo "Web:"
	@echo "  make web-start       Start the Next.js development server"
	@echo "  make web-start-prod  Start the built Next.js app"
	@echo "  make web-build       Build the web app"
	@echo "  make web-lint        Lint the web app"
	@echo "  make web-db-migrate  Run database migrations"
	@echo ""
	@echo "Mobile:"
	@echo "  make mobile-run      Run the Flutter app"
	@echo "  make mobile-build    Build the Flutter Android APK"
	@echo "  make mobile-analyze  Analyze the Flutter app"
	@echo "  make mobile-test     Run Flutter tests"

web-start:
	npm run dev

web-start-prod:
	npm run start

web-build:
	npm run build

web-lint:
	npm run lint

web-db-migrate:
	npm run db:migrate

mobile-run:
	cd mobile && flutter run

mobile-build:
	cd mobile && flutter build apk

mobile-analyze:
	cd mobile && flutter analyze

mobile-test:
	cd mobile && flutter test
