"""ASGI entry point: ``uvicorn fraudlens.bootstrap.asgi:app``."""

from fraudlens.bootstrap.app import create_app

app = create_app()
