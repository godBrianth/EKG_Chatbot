MATCH (c:Course)-[:HAS_PREREQUISITE]->(p:Course) WHERE toLower(c.id) = 'cos120' RETURN c.name, p.name;
