from typing import Any
from fastapi import APIRouter, Depends, HTTPException

from app.api.deps import CurrentUser
from app.models import CoursesPublic, CoursePublic, RoadmapNode, RoadmapEdge, RoadmapGraph
from app.services.chat_service import get_chat_service

router = APIRouter()

@router.get("/roadmap", response_model=RoadmapGraph)
def get_roadmap(current_user: CurrentUser) -> Any:
    """
    Retrieve the course roadmap graph (nodes and edges) from Neo4j.
    """
    try:
        chat_service = get_chat_service()
        graph = chat_service.graph
        
        # Get nodes
        nodes_query = "MATCH (c:Course) RETURN c.id as id, c.name as name"
        nodes_results = graph.query(nodes_query)
        nodes = [RoadmapNode(id=row.get("id", ""), name=row.get("name", "")) for row in nodes_results]
        
        # Get edges
        # In Neo4j schema: (Course A)-[:HAS_PREREQUISITE]->(Course B) means A requires B.
        # We reverse this so B points to A, which visually means "B leads to A".
        edges_query = """
        MATCH (s:Course)-[r:HAS_PREREQUISITE|HAS_COREQUISITE]->(t:Course)
        RETURN s.id as source, t.id as target, type(r) as type
        """
        edges_results = graph.query(edges_query)
        edges = []
        for row in edges_results:
            source = row.get("source")
            target = row.get("target")
            rel_type = row.get("type")
            
            if rel_type == "HAS_PREREQUISITE":
                # Reverse the arrow for prerequisite: B -> A
                edges.append(RoadmapEdge(source=target, target=source, type=rel_type))
            else:
                # Keep as is for co-requisite
                edges.append(RoadmapEdge(source=source, target=target, type=rel_type))
                
        return RoadmapGraph(nodes=nodes, edges=edges)
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error retrieving roadmap: {str(e)}")

@router.get("/", response_model=CoursesPublic)
def read_courses(
    current_user: CurrentUser,
    skip: int = 0,
    limit: int = 100,
) -> Any:
    """
    Retrieve courses from Neo4j graph database.
    """
    try:
        chat_service = get_chat_service()
        graph = chat_service.graph
        
        # Query Neo4j for courses with pagination
        query = """
        MATCH (c:Course)
        RETURN c
        SKIP $skip LIMIT $limit
        """
        results = graph.query(query, params={"skip": skip, "limit": limit})
        
        # Map results to CoursePublic model
        courses = []
        for row in results:
            node = row.get("c", {})
            courses.append(
                CoursePublic(
                    id=node.get("id", ""),
                    name=node.get("name", ""),
                    credits=node.get("credits"),
                    description=node.get("description")
                )
            )
            
        # Get total count
        count_query = "MATCH (c:Course) RETURN count(c) as total"
        count_result = graph.query(count_query)
        total_count = count_result[0]["total"] if count_result else len(courses)
        
        return CoursesPublic(data=courses, count=total_count)
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error retrieving courses: {str(e)}")
