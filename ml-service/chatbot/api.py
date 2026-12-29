import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from generation import repondre


@asynccontextmanager
async def cycle_de_vie(app: FastAPI):
    # préchauffage non bloquant en arrière-plan (ou avec garde d'erreur)
    async def warmup():
        try:
            await asyncio.to_thread(repondre, "Combien de CVE sont critiques ?")
            await asyncio.to_thread(repondre, "Que signifie une vulnérabilité de type injection ?")
        except Exception as e:
            print("Préchauffage impossible :", e)

    task = asyncio.create_task(warmup())
    try:
        yield
    finally:
        if not task.done():
            task.cancel()


app = FastAPI(title="API du chatbot vulnérabilités", lifespan=cycle_de_vie)


class Demande(BaseModel):
    question: str = Field(min_length=1, max_length=500)


@app.post("/chat")
async def chat(demande: Demande):
    try:
        reponse, sources = await asyncio.to_thread(repondre, demande.question)
    except TimeoutError as e:
        raise HTTPException(status_code=504, detail="Délai d'attente dépassé côté LLM") from e
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Erreur génération : {e}") from e
    return {"reponse": reponse, "sources": sources}
