import os
import sys
from neo4j import GraphDatabase

# Thêm đường dẫn app vào sys.path để có thể import config (nếu cần thiết, nhưng ở script độc lập thì đọc env trực tiếp cũng được)
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

NEO4J_URI = os.getenv("NEO4J_URI", "bolt://localhost:7687")
NEO4J_USER = os.getenv("NEO4J_USER", "neo4j")
NEO4J_PASSWORD = os.getenv("NEO4J_PASSWORD", "password")

def init_db():
    driver = GraphDatabase.driver(NEO4J_URI, auth=(NEO4J_USER, NEO4J_PASSWORD))
    
    # Xóa dữ liệu cũ nếu có
    clear_query = "MATCH (n) DETACH DELETE n"
    
    # Tạo các node và relationships
    # Một số Course, Module, Lesson, Concept cho ngành CNTT (ví dụ: Lập trình, Cấu trúc dữ liệu...)
    # Đọc dữ liệu từ file cypher bên ngoài để dễ quản lý
    seed_file_path = os.path.join(os.path.dirname(__file__), 'seed_data.cypher')
    try:
        with open(seed_file_path, 'r', encoding='utf-8') as f:
            seed_query = f.read()
    except FileNotFoundError:
        logger.error(f"Không tìm thấy file {seed_file_path}")
        driver.close()
        return
    
    try:
        with driver.session() as session:
            # Cypher nhiều statement cách nhau bằng dấu ; cần phải chạy tách ra hoặc dùng Transaction
            # Tốt nhất là split ra từng phần
            queries = [q.strip() for q in seed_query.split(';') if q.strip()]
            for q in queries:
                session.run(q)
        logger.info("Khởi tạo dữ liệu Neo4j (EKG) thành công!")
    except Exception as e:
        logger.error(f"Lỗi khi khởi tạo Neo4j: {e}")
    finally:
        driver.close()

if __name__ == "__main__":
    init_db()
