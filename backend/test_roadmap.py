from app.api.routes.courses import get_roadmap
from app.models import RoadmapGraph
import json

try:
    graph = get_roadmap(current_user=None)
    print(graph.model_dump_json())
except Exception as e:
    print(str(e))
