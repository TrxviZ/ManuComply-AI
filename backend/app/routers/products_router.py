from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Product, User
from app.auth import get_current_user
from app.serializers import serialize_product

router = APIRouter(prefix="/api/products", tags=["Products"])


@router.get("")
def list_products(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    products = db.query(Product).order_by(Product.id.asc()).all()
    return {"products": [serialize_product(p) for p in products]}
