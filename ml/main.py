from fastapi import FastAPI
from pydantic import BaseModel, Field, FiniteFloat
import numpy as np

app = FastAPI()


class Request(BaseModel):
    closes: list[FiniteFloat] = Field(min_length=700, max_length=5000)
    days: int = Field(ge=1, le=252)


@app.post("/forecast")
def evaluate(req: Request):
    p = np.array(req.closes)
    if np.any(p <= 0):
        from fastapi import HTTPException
        raise HTTPException(422, "Positive closes required")
    h = req.days
    x = np.column_stack([np.ones(len(p)), p / np.roll(p, 5) - 1, p / np.roll(p, 20) - 1])
    y = p[h:] / p[:-h] - 1
    rows = []
    for t in range(max(120+h, len(y)-160), len(y), max(1, h//8)):
        train = slice(20, t-h+1)
        beta = np.linalg.lstsq(x[train], y[train], rcond=None)[0]
        rows.append((float(x[t] @ beta), float(y[t]), t))
    pred, actual, _ = np.array(rows).T
    return dict(version="ols-lags-v1", days=h, samples=len(rows),
                mae=float(np.abs(pred-actual).mean()), baseline=float(np.abs(actual).mean()),
                rmse=float(np.sqrt(np.mean((pred-actual)**2))),
                direction=float(np.mean(np.sign(pred)==np.sign(actual))),
                history=rows, target=None, reason="Synthetic history only. No validated forecast.")
