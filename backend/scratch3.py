import asyncio
from app.services.chat_service import get_chat_service

async def main():
    svc = get_chat_service()
    question = 'Để học được môn Trí tuệ nhân tạo (CMP169) thì tôi có cần học môn Toán rời rạc không?'
    res = svc.chain.cypher_generation_chain.invoke({"question": question, "schema": svc.graph.schema})
    cypher = res.get("text", "") if isinstance(res, dict) else str(res)
    print("Extracted Query:", cypher)
    
    if cypher.startswith("```cypher"):
        cypher = cypher.split("```cypher")[1].split("```")[0].strip()
    elif cypher.startswith("```"):
        cypher = cypher.split("```")[1].split("```")[0].strip()
        
    try:
        context = svc.graph.query(cypher)
        print("Graph context:", context)
    except Exception as e:
        print("Query error:", str(e))

asyncio.run(main())
