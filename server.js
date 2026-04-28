const express = require("express");
const axios = require("axios");

const app = express();
app.use(express.json());

const VERIFY_TOKEN = "black_meridian_token";
const ACCESS_TOKEN = "YOUR_WHATSAPP_ACCESS_TOKEN";
const PHONE_NUMBER_ID = "YOUR_PHONE_NUMBER_ID";

// Temporary in-memory storage (replace with DB later)
let users = {};

// 🔐 Webhook verification
app.get("/webhook", (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (mode === "subscribe" && token === VERIFY_TOKEN) {
    return res.status(200).send(challenge);
  }
  res.sendStatus(403);
});

// 📩 Handle incoming messages
app.post("/webhook", async (req, res) => {
  const message = req.body.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
  const from = message?.from;

  if (!from) return res.sendStatus(200);

  if (!users[from]) users[from] = { step: "start" };

  const user = users[from];

  // Handle button replies
  if (message?.interactive?.button_reply) {
    const replyId = message.interactive.button_reply.id;

    // STEP 1: Start booking
    if (replyId === "book_now") {
      user.step = "service";

      await sendButtons(from, "What type of shoot is this?", [
        { id: "wedding", title: "Wedding" },
        { id: "corporate", title: "Corporate" },
        { id: "photoshoot", title: "Photoshoot" },
      ]);
    }

    // STEP 2: Service selected
    else if (["wedding", "corporate", "photoshoot"].includes(replyId)) {
      user.service = replyId;
      user.step = "date";

      await sendButtons(from, "Choose a date option:", [
        { id: "weekend", title: "This Weekend" },
        { id: "next_weekend", title: "Next Weekend" },
        { id: "custom_date", title: "Pick Date" },
      ]);
    }

    // STEP 3: Date option
    else if (replyId === "custom_date") {
      user.step = "custom_date";
      await sendText(from, "Please type your preferred date (e.g. 12 May 2026)");
    }

    else if (["weekend", "next_weekend"].includes(replyId)) {
      user.date = replyId;
      user.step = "time";

      await sendButtons(from, "בחר a time:", [
        { id: "morning", title: "Morning" },
        { id: "afternoon", title: "Afternoon" },
        { id: "evening", title: "Evening" },
      ]);
    }

    // STEP 4: Time
    else if (["morning", "afternoon", "evening"].includes(replyId)) {
      user.time = replyId;
      user.step = "details";

      await sendText(from, "Please enter your full name and contact number.");
    }

    // STEP 5: Confirm
    else if (replyId === "confirm") {
      await sendText(from, "✅ Booking received! We’ll confirm shortly.");
      users[from] = { step: "start" };
    }
  }

  // Handle text input
  else if (message?.text?.body) {
    const text = message.text.body;

    if (user.step === "custom_date") {
      user.date = text;
      user.step = "time";

      await sendButtons(from, "Choose a time:", [
        { id: "morning", title: "Morning" },
        { id: "afternoon", title: "Afternoon" },
        { id: "evening", title: "Evening" },
      ]);
    }

    else if (user.step === "details") {
      user.details = text;
      user.step = "confirm";

      await sendButtons(
        from,
        `Confirm booking:\n${user.service} | ${user.date} | ${user.time}`,
        [{ id: "confirm", title: "Confirm" }]
      );
    }
  }

  res.sendStatus(200);
});

// 📤 Send text
async function sendText(to, body) {
  await axios.post(
    `https://graph.facebook.com/v18.0/${PHONE_NUMBER_ID}/messages`,
    {
      messaging_product: "whatsapp",
      to,
      text: { body },
    },
    {
      headers: {
        Authorization: `Bearer ${ACCESS_TOKEN}`,
        "Content-Type": "application/json",
      },
    }
  );
}

// 🔘 Send buttons
async function sendButtons(to, body, buttons) {
  await axios.post(
    `https://graph.facebook.com/v18.0/${PHONE_NUMBER_ID}/messages`,
    {
      messaging_product: "whatsapp",
      to,
      type: "interactive",
      interactive: {
        type: "button",
        body: { text: body },
        action: {
          buttons: buttons.map((b) => ({
            type: "reply",
            reply: b,
          })),
        },
      },
    },
    {
      headers: {
        Authorization: `Bearer ${ACCESS_TOKEN}`,
        "Content-Type": "application/json",
      },
    }
  );
}

app.listen(3000, () => console.log("Server running"));