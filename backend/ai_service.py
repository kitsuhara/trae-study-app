import json
import os

from openai import OpenAI
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(__file__), "..", ".env"))

_client = OpenAI(
    base_url=os.getenv("ARK_BASE_URL", "https://ark.cn-beijing.volces.com/api/v3"),
    api_key=os.getenv("ARK_API_KEY"),
)

MODEL = os.getenv("ARK_MODEL", "doubao-seed-2-0-lite-260215")

SYSTEM_PROMPT = """你是一个专业的出题老师。根据用户提供的学习资料内容，生成记忆测试题目。

要求：
1. 生成选择题（4个选项，1个正确答案）和判断题（对/错）混合的题目
2. 题目数量根据内容长度决定，一般5-15题
3. 题目应覆盖资料中的关键知识点
4. 难度适中，侧重记忆和理解

你必须严格按照以下JSON格式返回，不要返回任何其他内容：
{
  "questions": [
    {
      "type": "choice",
      "question": "题目内容",
      "options": ["A. 选项1", "B. 选项2", "C. 选项3", "D. 选项4"],
      "answer": "A",
      "explanation": "答案解析"
    },
    {
      "type": "judge",
      "question": "题目内容",
      "answer": "对",
      "explanation": "答案解析"
    }
  ]
}"""


def generate_quiz(content: str) -> dict:
    truncated = content[:8000] if len(content) > 8000 else content

    user_prompt = f"""请根据以下学习资料内容生成记忆测试题目：

---
{truncated}
---

请生成选择题和判断题，严格按照JSON格式返回。"""

    response = _client.chat.completions.create(
        model=MODEL,
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": user_prompt},
        ],
        temperature=0.7,
        max_tokens=4096,
    )

    raw = response.choices[0].message.content.strip()

    json_str = raw
    if "```json" in json_str:
        json_str = json_str.split("```json")[1].split("```")[0].strip()
    elif "```" in json_str:
        json_str = json_str.split("```")[1].split("```")[0].strip()

    try:
        result = json.loads(json_str)
    except json.JSONDecodeError:
        start = json_str.find("{")
        end = json_str.rfind("}") + 1
        if start != -1 and end > start:
            result = json.loads(json_str[start:end])
        else:
            result = {"questions": []}

    return result
