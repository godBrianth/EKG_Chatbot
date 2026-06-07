import os
from neo4j import GraphDatabase

uri = os.getenv('NEO4J_URI', 'bolt://localhost:7687')
user = os.getenv('NEO4J_USER', 'neo4j')
password = os.getenv('NEO4J_PASSWORD', 'password')

driver = GraphDatabase.driver(uri, auth=(user, password))
with driver.session() as session:
    result = session.run('MATCH (n) RETURN count(n) as count')
    print('Nodes in DB:', result.single()['count'])
driver.close()
