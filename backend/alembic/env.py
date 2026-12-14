"""
Alembic environment configuration.
Connects to our app's database and discovers all models
for autogenerate support.
"""

import sys
from logging.config import fileConfig
from pathlib import Path

from sqlalchemy import engine_from_config, pool
from alembic import context

# Add the backend directory to sys.path so we can import app modules
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.config import settings
from app.database import Base

# Import the model registry so Base.metadata sees ALL tables (including
# job_descriptions, cv_jd_matches, cover_letters) for autogenerate.
import app.models  # noqa: F401

# Alembic Config object
config = context.config

# Override sqlalchemy.url from our app settings.
#
# The value goes through configparser, which treats "%" as the start of an
# interpolation token - so a URL-encoded password (Supabase hands out passwords
# containing "," and "$", which percent-encode to %2C and %24) raises
# "invalid interpolation syntax" and takes the whole migration down. Since
# run_migrations is unguarded in the lifespan, that is a startup crash, not a
# degraded boot. Doubling the percent signs escapes them for configparser; the
# value it hands back to SQLAlchemy is the original string.
config.set_main_option("sqlalchemy.url", settings.DATABASE_URL.replace("%", "%%"))

# Set up Python logging from the config file - for the alembic command only. The
# app migrates itself at startup, and there fileConfig would disable every
# logger already created, silencing the server until the next restart.
if config.config_file_name is not None and config.attributes.get("configure_logger", True):
    fileConfig(config.config_file_name)

# This is the MetaData object for autogenerate support
target_metadata = Base.metadata


def run_migrations_offline() -> None:
    """Run migrations in 'offline' mode."""
    url = config.get_main_option("sqlalchemy.url")
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        render_as_batch=True,  # Required for SQLite ALTER TABLE support
    )

    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    """Run migrations in 'online' mode."""
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )

    with connectable.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            render_as_batch=True,  # Required for SQLite ALTER TABLE support
        )

        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
