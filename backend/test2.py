from app.api.routes.courses import get_roadmap

try:
    roadmap = get_roadmap(current_user=None)
    print(f"Nodes: {len(roadmap.nodes)}")
    print(f"Edges: {len(roadmap.edges)}")
except Exception as e:
    print(f"Error: {e}")
