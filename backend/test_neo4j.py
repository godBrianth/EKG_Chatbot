from app.services.chat_service import get_chat_service

chat_service = get_chat_service()
graph = chat_service.graph
nodes = graph.query("MATCH (c:Course) RETURN c.id as id, c.name as name")
edges = graph.query("MATCH (s:Course)-[r:HAS_PREREQUISITE|HAS_COREQUISITE]->(t:Course) RETURN s.id as source, t.id as target, type(r) as type")

print("Nodes:", nodes)
print("Edges:", edges)
