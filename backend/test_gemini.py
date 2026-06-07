import sys
import os
from app.core.config import settings
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_core.messages import HumanMessage

try:
    print("Testing Gemini API Key:", settings.GEMINI_API_KEY[:5] + "..." if settings.GEMINI_API_KEY else "None")
    llm = ChatGoogleGenerativeAI(
        model="gemini-flash-latest", 
        google_api_key=settings.GEMINI_API_KEY,
        temperature=0
    )
    res = llm.invoke([HumanMessage(content="Hello")])
    print("Success! Response:", res.content)
except Exception as e:
    import traceback
    print("ERROR CAUGHT:")
    traceback.print_exc()
