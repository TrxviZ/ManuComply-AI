"""Standalone database initialization & demo seeding script."""
from app.database import Base, engine, SessionLocal
from app.seed_data import seed_database


def main():
    print("Creating ManuComply AI database tables...")
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db, force_reset=False)
        print("Database initialized and demo data ready.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
