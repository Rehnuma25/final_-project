from pydantic import BaseModel, EmailStr, Field
from typing import Optional
from datetime import datetime


class RegistrationCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class RegistrationResponse(BaseModel):
    message: str
    email: str
    status: str


class RegistrationRequestResponse(BaseModel):
    user_id: int
    full_name: Optional[str] = None
    email: str
    role: str
    registration_status: str
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True