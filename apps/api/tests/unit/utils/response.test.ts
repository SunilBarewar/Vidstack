import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { sendError, sendSuccess } from "@/utils/response";

describe("sendSuccess", () => {
  it("wraps data with a message and defaults to 200", async () => {
    const app = express().get("/", (_req, res) => {
      sendSuccess(res, { message: "Fetched", data: { id: 1 } });
    });
    const res = await request(app).get("/").expect(200);
    expect(res.body).toEqual({ success: true, message: "Fetched", data: { id: 1 } });
  });

  it("uses the given status", async () => {
    const app = express().post("/", (_req, res) => {
      sendSuccess(res, { status: 201, message: "Created", data: null });
    });
    await request(app).post("/").expect(201, { success: true, message: "Created", data: null });
  });
});

describe("sendError", () => {
  it("puts the code, details and request id under error", async () => {
    const app = express().get("/", (_req, res) => {
      sendError(res, {
        status: 422,
        message: "Nope",
        code: "nope",
        details: { field: ["bad"] },
        requestId: "req-1",
      });
    });
    const res = await request(app).get("/").expect(422);
    expect(res.body).toEqual({
      success: false,
      message: "Nope",
      error: { code: "nope", details: { field: ["bad"] }, requestId: "req-1" },
    });
  });

  it("leaves out details when there are none", async () => {
    const app = express().get("/", (_req, res) => {
      sendError(res, { status: 400, message: "Bad", code: "bad" });
    });
    const res = await request(app).get("/").expect(400);
    expect(res.body.error).not.toHaveProperty("details");
  });
});
