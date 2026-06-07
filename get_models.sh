#!/bin/bash
cd /home/tanhung/ekg_chatbot
docker compose exec backend python -c "
import google.generativeai as genai
from app.core.config import settings
genai.configure(api_key=settings.GEMINI_API_KEY)
print([m.name for m in genai.list_models() if 'generateContent' in m.supported_generation_methods])
"
