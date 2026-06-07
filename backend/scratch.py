import sys
from app.services.chat_service import ChatService
service = ChatService()
try:
    res = service.chain.cypher_generation_chain.invoke({'question': 'Môn Thực hành an toàn máy chủ Windows có mã là gì và bao nhiêu tín chỉ thực hành?', 'schema': service.graph.schema})
    cypher_query = res.get("text", "") if isinstance(res, dict) else str(res)
    if cypher_query.startswith("```cypher"):
        cypher_query = cypher_query.split("```cypher")[1].split("```")[0].strip()
    elif cypher_query.startswith("```"):
        cypher_query = cypher_query.split("```")[1].split("```")[0].strip()
    print("Extracted Query:", cypher_query)
    context = service.graph.query(cypher_query)
    print("Graph context:", context)
except Exception as e:
    print('Error:', e)
