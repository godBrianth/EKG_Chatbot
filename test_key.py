import asyncio
from app.core.config import settings
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_core.messages import HumanMessage

async def main():
    print(f'API KEY from settings: {settings.GEMINI_API_KEY}')
    llm = ChatGoogleGenerativeAI(
        model='gemini-2.5-pro', 
        google_api_key=settings.GEMINI_API_KEY,
        temperature=0
    )
    try:
        res = await llm.ainvoke([HumanMessage(content='hello')])
        print(res.content)
    except Exception as e:
        print(f'ERROR: {e}')

asyncio.run(main())
