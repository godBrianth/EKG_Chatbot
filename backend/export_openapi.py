import json
from app.main import app

openapi_schema = app.openapi()
with open("../frontend/openapi.json", "w", encoding="utf-8") as f:
    json.dump(openapi_schema, f, ensure_ascii=False, indent=2)
print("OpenAPI schema exported to frontend/openapi.json")
