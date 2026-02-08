from fastapi import FastAPI, File, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from rembg import remove, new_session
from PIL import Image
import io
import os

# Set U2NET_HOME to /tmp on Vercel as it's the only writable directory
if os.getenv("VERCEL"):
    os.environ["U2NET_HOME"] = "/tmp"

app = FastAPI()

# Initialize session with u2netp (lightweight model) for better performance on serverless
model_name = "u2netp"
session = new_session(model_name)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
def read_root():
    return {"message": "Welcome to the Background Remover API"}

@app.post("/remove-bg")
async def remove_background(file: UploadFile = File(...)):
    print(f"Received file: {file.filename}")
    try:
        image_data = await file.read()
        print(f"Read {len(image_data)} bytes")
        image = Image.open(io.BytesIO(image_data))
        print("Image opened successfully")
        
        print("Starting background removal...")
        # Use u2netp session and alpha_matting=False for harder edges base
        output = remove(image, session=session, alpha_matting=False)
        
        # Post-process for hard edges (Thresholding)
        # Convert to RGBA if not already
        output = output.convert("RGBA")
        datas = output.getdata()
        
        newData = []
        for item in datas:
            # item is (R, G, B, A)
            if item[3] > 0: # If not fully transparent
                 # Force full opacity if it has any opacity (or use a threshold like 128)
                 # User asked for "dont make edges soft", so we want binary alpha.
                 if item[3] > 10: # Low threshold to keep more details, or 128 for stricter
                     newData.append((item[0], item[1], item[2], 255))
                 else:
                     newData.append((item[0], item[1], item[2], 0))
            else:
                newData.append(item)
        
        output.putdata(newData)
        
        print("Background removed successfully")
        
        img_byte_arr = io.BytesIO()
        output.save(img_byte_arr, format='PNG')
        img_byte_arr = img_byte_arr.getvalue()
        
        # Return as bytes
        from fastapi.responses import Response
        return Response(content=img_byte_arr, media_type="image/png")
    except Exception as e:
        print(f"Error processing image: {e}")
        from fastapi.responses import JSONResponse
        return JSONResponse(status_code=500, content={"error": str(e)})
