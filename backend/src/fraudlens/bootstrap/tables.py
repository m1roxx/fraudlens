"""Imports the tables of every module so that the shared metadata is complete."""

from fraudlens.modules.analyses.infrastructure import tables as analyses_tables
from fraudlens.modules.calls.infrastructure import tables as calls_tables
from fraudlens.modules.identity.infrastructure import tables as identity_tables
from fraudlens.modules.notifications.infrastructure import tables as notifications_tables
from fraudlens.shared.infrastructure.db import metadata

__all__ = ["analyses_tables", "calls_tables", "identity_tables", "metadata", "notifications_tables"]
