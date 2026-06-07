import sys
from app.services.chat_service import ChatService
service = ChatService()
try:
    question = 'Môn Thực hành an toàn máy chủ Windows có mã là gì và bao nhiêu tín chỉ thực hành?'
    res = service.chain.cypher_generation_chain.invoke({'question': question, 'schema': service.graph.schema})
    cypher_query = res.get("text", "") if isinstance(res, dict) else str(res)
    if cypher_query.startswith("```cypher"):
        cypher_query = cypher_query.split("```cypher")[1].split("```")[0].strip()
    elif cypher_query.startswith("```"):
        cypher_query = cypher_query.split("```")[1].split("```")[0].strip()
    context = service.graph.query(cypher_query)
    
    prompt_value = service.qa_prompt.format_prompt(context=str(context), question=question)
    print("PROMPT TO QA LLM:\n", prompt_value.to_string())
    
    qa_res = service.llm.invoke(prompt_value.to_messages())
    print("\nQA LLM RESPONSE:\n", qa_res.content)
except Exception as e:
    print('Error:', e)
