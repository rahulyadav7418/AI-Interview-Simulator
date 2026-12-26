require("dotenv").config();

const express = require("express");
const app = express();

const mongoose = require("mongoose");
const Interview = require("./models/interview.js");
const User = require("./models/user.js");
const auth = require("./middleware/auth.js");

const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const cors = require("cors");
// const ollama = require("ollama").default;
const axios = require("axios");

app.use(cors());
app.use(express.json());

main()
  .then((res) => {
    console.log("Connection Succesful");
  })
  .catch((err) => {
    console.log(err);
  });

async function main() {
  await mongoose.connect("mongodb://127.0.0.1:27017/AiInterviewSimulator");
}

//fetch the data
app.get("/interviews", auth, async (req, res) => {
  const data = await Interview.find({ userId: req.user.id });

  res.json(data);
});

//post the data
app.post("/interviews", auth, async (req, res) => {
  const newInterview = new Interview({
    ...req.body,
    userId: req.user.id,
  });

  await newInterview.save();

  res.send("Data Saved");
});

//Create Signup API
app.post("/signup", async (req, res) => {
  const { name, email, password } = req.body;

  const hashedPassword = await bcrypt.hash(password, 10);

  const newUser = new User({
    name,
    email,
    password: hashedPassword,
  });

  await newUser.save();

  res.send("user registered successfully");
});

//Login
app.post("/login", async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email });

  if (!user) {
    return res.status(400).json({ message: "User not found" });
  }

  const isPasswordCorrect = await bcrypt.compare(password, user.password);

  if (!isPasswordCorrect) {
    return res.status(400).json({ message: "Invalid password" });
  }

  const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET);

  res.json({
    message: "Login successful",
    token: token,
  });
});

//AI Evaluation
app.post("/evaluate", auth, async (req, res) => {
  const { question, answer } = req.body;

  try {
    const response = await axios.post(
      "https://openrouter.ai/api/v1/chat/completions",

      {
        model: "openrouter/free",
        messages: [
          {
            role: "user",
            content: `Evaluate this interview answer.

            Question: ${question}

            Answer: ${answer}

            Give a score from 0 to 10.

            Return ONLY valid JSON:
            {
                "score": 0,
                "feedback": "brief feedback"
            }`,
          },
        ],
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
          "Content-Type": "application/json",
        },
      },
    );
    console.log("OpenRouter response:", response.data);

    const evaluation = response.data.choices[0].message.content;

    console.log(evaluation);

    res.json({
      evaluation: evaluation,
    });
  } catch (err) {
    console.log(err.response?.data || err.message);
    res.status(500).json({
      error: "AI evaluation failed",
    });
  }
});

//destroy
app.delete("/interviews/:id", auth, async (req, res) => {
  try {
    const interview = await Interview.findById(req.params.id);
    if (!interview) {
      return res.status(404).json({ message: "Interview not found" });
    }

    if (interview.userId.toString() !== req.user.id) {
      return res.status(403).json({ message: "Not allowed" });
    }

    let deleteInterview = await Interview.deleteOne({ _id: interview._id });

    res.json({ message: "Interview deleted successfully" });
  } catch (err) {
    console.log(err);
    return res.status(500).json({ message: "Server error" });
  }
});

//Update
app.put("/interviews/:id", auth, async (req, res) => {
  try {
    const interview = await Interview.findById(req.params.id);

    if (!interview) {
      return res.status(404).json({ message: "Interview not found" });
    }

    if (interview.userId.toString() !== req.user.id) {
      return res.status(403).json({ message: "Not allowed" });
    }

    const { answers, score, percentage } = req.body;

    let updatedInterview = await Interview.findByIdAndUpdate(
      req.params.id,
      { answers, score, percentage },
      { new: true },
    );

    res.json(updatedInterview);
  } catch (err) {
    console.log(err); // pehle log, phir return
    return res.status(500).json({ message: "Server error" });
  }
});

app.get("/", (req, res) => {
  res.send("Server is running");
});

app.listen(8080, () => {
  console.log("Server is listening on port 8080");
});
