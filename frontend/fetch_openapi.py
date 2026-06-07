import urllib.request
import urllib.error

url = 'http://localhost:8000/api/v1/openapi.json'
try:
    with urllib.request.urlopen(url) as response:
        data = response.read().decode('utf-8')
        with open('openapi.json', 'w', encoding='utf-8') as f:
            f.write(data)
    print('openapi.json saved.')
except Exception as e:
    print('Error:', e)
