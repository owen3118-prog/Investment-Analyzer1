from flask import Flask, jsonify
from flask_cors import CORS

app = Flask(__name__)

CORS(app)

@app.route("/api/analyse", methods=["POST"])
def analyse():

    return jsonify({
        "score": 82,
        "yield": 10.4,
        "strategy": "BRRR",
        "ai": "Strong investment opportunity."
    })

app.run(host="0.0.0.0", port=81)