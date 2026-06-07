import os
from typing import List, Dict, Any
from langchain_community.graphs import Neo4jGraph
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_community.chains.graph_qa.cypher import GraphCypherQAChain
from langchain_core.prompts import PromptTemplate
from app.core.config import settings


class ChatService:
    def __init__(self):
        # Khởi tạo kết nối Neo4j
        # Trong Docker network, service name có thể là db, hoặc phải map host port
        self.graph = Neo4jGraph(
            url=settings.NEO4J_URI,
            username=settings.NEO4J_USER,
            password=settings.NEO4J_PASSWORD,
        )

        # Khởi tạo mô hình LLM (Gemini)
        self.llm = ChatGoogleGenerativeAI(
            model="gemini-flash-latest",
            google_api_key=settings.GEMINI_API_KEY,
            temperature=0,
            streaming=True,
            max_retries=0,
        )

        # Custom prompt để hướng dẫn LLM tạo Cypher phù hợp với Schema
        self.cypher_generation_template = """Task: Generate Cypher statement to query a graph database.
Instructions:
Use only the provided relationship types and properties in the schema.
Do not use any other relationship types or properties that are not provided.
Schema:
{schema}
Note: Do not include any explanations or apologies in your responses.
Do not respond to any questions that might ask anything else than for you to construct a Cypher statement.
Do not include any text except the generated Cypher statement.
Always use case-insensitive matching for string properties using toLower() CONTAINS toLower().
When searching for a course by its code/ID (Mã học phần), you must check the 'id' property using toLower(c.id) = toLower('...').
CRITICAL: ALWAYS return the full node (e.g., RETURN c, p) rather than individual properties, so the answering model has the complete context (name, id, credits, etc.) to construct a proper answer.

The graph contains Courses, Modules, Concepts.
Relations (CRITICAL WARNING ON ARROW DIRECTION):
The arrow for HAS_PREREQUISITE points FROM the advanced course TO the foundational course.
For example, if Course B must be completed BEFORE Course A, the graph stores it as: (Course A)-[:HAS_PREREQUISITE]->(Course B).
DO NOT REVERSE THIS ARROW! 

(Course A)-[:HAS_COREQUISITE]->(Course B) means Course A requires Course B to be studied at the same time.
(Module)-[:COVERS]->(Concept)
(Course)-[:COVERS]->(Concept)

Examples:
Question: Học phần CMP164 là môn gì? Có mấy tín chỉ lý thuyết?
Cypher: MATCH (course:Course) WHERE toLower(course.id) = toLower('CMP164') OR toLower(course.name) CONTAINS toLower('cmp164') RETURN course

Question: Để được học môn Cấu trúc dữ liệu và giải thuật (COS120), tôi cần phải hoàn thành môn nào trước?
Cypher: MATCH (c:Course) WHERE toLower(c.id) = toLower('cos120') OR toLower(c.name) CONTAINS toLower('cấu trúc dữ liệu và giải thuật') OPTIONAL MATCH (c)-[:HAS_PREREQUISITE]->(p:Course) RETURN c, p

Question: Các môn X, Y, Z có chung môn tiên quyết nào không?
Cypher: MATCH (c:Course) WHERE toLower(c.name) CONTAINS toLower('x') OR toLower(c.name) CONTAINS toLower('y') OR toLower(c.name) CONTAINS toLower('z') OPTIONAL MATCH (c)-[:HAS_PREREQUISITE]->(p:Course) RETURN c, p

Question: Môn nào yêu cầu phải học môn Lập trình Web trước?
Cypher: MATCH (p:Course) WHERE toLower(p.name) CONTAINS toLower('lập trình web') OPTIONAL MATCH (c:Course)-[:HAS_PREREQUISITE]->(p) RETURN c, p

CRITICAL WARNING: When asking about a course's prerequisites, ALWAYS use `OPTIONAL MATCH` for the relationship (e.g., `OPTIONAL MATCH (c)-[:HAS_PREREQUISITE]->(p)`) so that the query still returns the course `c` even if it has no prerequisites. Do not use a strict `MATCH` for relationships unless you specifically only want courses that HAVE that relationship.

Question: Gợi ý cho tôi lộ trình học Web Frontend
Cypher: MATCH (c:Course) WHERE toLower(c.name) CONTAINS toLower('web') OR toLower(c.name) CONTAINS toLower('frontend') OR toLower(c.description) CONTAINS toLower('frontend') OR toLower(c.description) CONTAINS toLower('web') RETURN c

Question: {question}
"""
        self.cypher_prompt = PromptTemplate(
            input_variables=["schema", "question"],
            template=self.cypher_generation_template,
        )

        self.qa_generation_template = """You are a helpful and intelligent educational assistant specializing in Information Technology (Công nghệ thông tin).
First, review the following knowledge graph context. 
If the context contains data, use it to formulate a comprehensive answer.
If the context is empty ([]), it means there are NO records in the database that match the user's search criteria. In this case:
1. You MUST explicitly state that there are no matching records found in the current curriculum.
2. IF AND ONLY IF the user's question is related to Information Technology (IT, Computer Science, Software Engineering, Web Development, etc.), you may use your general knowledge to provide a helpful, enthusiastic, and detailed suggestion or roadmap as a fallback.
3. IF the user's question is about ANY OTHER FIELD (e.g. Accounting, Economics, Medicine, Law, Business, etc.), you MUST STOP immediately after stating the information is missing. DO NOT provide any general suggestions, roadmaps, or advice for non-IT fields.
If the question is completely unrelated to educational courses, prerequisites, or the university curriculum, politely decline to answer.
Always answer in Vietnamese. Be detailed, friendly, and format your answer beautifully using markdown.
CRITICAL INSTRUCTION: Do NOT generate any Mermaid diagrams or code blocks starting with `mermaid` or `graph`. The chat interface does not support rendering diagrams. Use bulleted lists to explain roadmaps or relationships instead.

Context: {context}

Question: {question}
Helpful Answer in Vietnamese:"""
        self.qa_prompt = PromptTemplate(
            input_variables=["context", "question"],
            template=self.qa_generation_template,
        )

        # Cấu hình Chain
        self.chain = GraphCypherQAChain.from_llm(
            self.llm,
            graph=self.graph,
            verbose=True,
            cypher_prompt=self.cypher_prompt,
            qa_prompt=self.qa_prompt,
            allow_dangerous_requests=True,
            return_direct=False,
        )

    def process_message(self, message: str, history: List[Dict[str, str]]) -> str:
        """
        Xử lý tin nhắn của người dùng và trả về câu trả lời.
        """
        try:
            response = self.chain.invoke({"query": message})
            return response["result"]
        except Exception as e:
            return f"Xin lỗi, tôi gặp lỗi khi truy xuất dữ liệu từ đồ thị tri thức. Chi tiết lỗi: {str(e)}"

    async def stream_message(self, message: str, history: List[Dict[str, str]]):
        """
        Stream response for UI.
        """
        try:
            # 1. Sinh câu lệnh Cypher
            try:
                cypher_query_res = self.chain.cypher_generation_chain.invoke(
                    {"question": message, "schema": self.graph.schema}
                )
                cypher_query = (
                    cypher_query_res.get("text", "")
                    if isinstance(cypher_query_res, dict)
                    else str(cypher_query_res)
                )
            except Exception as cypher_e:
                err_str = str(cypher_e).lower()
                if "503" in err_str or "429" in err_str or "quota" in err_str or "high demand" in err_str:
                    raise Exception(f"Cypher generation failed: {str(cypher_e)}")
                cypher_query = ""

            cypher_query = cypher_query.strip()
            if cypher_query.startswith("```cypher"):
                cypher_query = (
                    cypher_query.split("```cypher")[1].split("```")[0].strip()
                )
            elif cypher_query.startswith("```"):
                cypher_query = cypher_query.split("```")[1].split("```")[0].strip()

            # 2. Truy vấn Neo4j
            try:
                context = self.graph.query(cypher_query) if cypher_query else []
            except Exception as query_e:
                context = []  # fallback

            # 3. Kết hợp history để giữ ngữ cảnh (chỉ lấy 3 câu gần nhất để tiết kiệm token)
            history_str = "\n".join(
                [
                    f"{msg['role'].capitalize()}: {msg['content']}"
                    for msg in history[-3:]
                ]
            )
            full_question = (
                f"Chat history:\n{history_str}\n\nCurrent Question: {message}"
                if history
                else message
            )

            # 4. Stream câu trả lời cuối cùng
            prompt_value = self.qa_prompt.format_prompt(
                context=str(context), question=full_question
            )

            has_yielded = False
            async for chunk in self.llm.astream(prompt_value.to_messages()):
                if getattr(chunk, "content", None):
                    has_yielded = True
                    if isinstance(chunk.content, str):
                        yield chunk.content
                    elif isinstance(chunk.content, list):
                        for block in chunk.content:
                            if isinstance(block, dict) and "text" in block:
                                yield block["text"]
                            elif isinstance(block, str):
                                yield block
                elif isinstance(chunk, str) and chunk:
                    has_yielded = True
                    yield chunk

            if not has_yielded:
                yield "Xin lỗi, hiện tại AI không thể tạo ra câu trả lời. Có thể do lỗi kết nối nội bộ hoặc bộ lọc an toàn của Google đã chặn nội dung. Vui lòng thử lại với một câu hỏi khác."

        except Exception as e:
            error_msg = str(e)
            if "503" in error_msg or "high demand" in error_msg.lower():
                yield "\n\n*Xin lỗi, hệ thống AI hiện đang quá tải (High Demand). Vui lòng thử lại sau ít phút.*"
            elif "429" in error_msg or "quota" in error_msg.lower():
                yield "\n\n*Xin lỗi, hệ thống AI đang bị quá tải số lượng truy vấn trong một phút do giới hạn của gói miễn phí (Rate Limit). Vui lòng chờ khoảng 1 phút và thử lại câu hỏi nhé.*"
            elif "404" in error_msg or "not found" in error_msg.lower():
                yield "\n\n*Xin lỗi, cấu hình model AI không chính xác hoặc API Key không hỗ trợ model này. Vui lòng kiểm tra lại thiết lập.*"
            else:
                yield f"\n\n*Xin lỗi, tôi gặp lỗi trong quá trình tạo câu trả lời:* `{error_msg}`"


# Singleton instance
chat_service = None


def get_chat_service():
    global chat_service
    if not chat_service:
        chat_service = ChatService()
    return chat_service
