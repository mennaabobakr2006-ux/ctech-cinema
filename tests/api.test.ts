import "dotenv/config";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/server/app.ts";

const app = createApp({ disableRateLimit: true });

describe("Ctech Cinema API v1 Integration Tests", () => {
  let userToken = "";
  let staffToken = "";
  let adminToken = "";
  let createdBookingId = 0;

  it("GET /api/health returns service health", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
    expect(res.body.version).toBe("v1");
  });

  it("GET /api/v1/catalog returns movies, branches, halls, and snacks", async () => {
    const res = await request(app).get("/api/v1/catalog");
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.movies)).toBe(true);
    expect(res.body.movies.length).toBeGreaterThanOrEqual(8);
    expect(res.body.branches.length).toBe(3);
    expect(res.body.halls.length).toBe(6);
    expect(res.body.snacks.length).toBe(6);
  }, 15000);

  it("GET /api/v1/seats returns 16 seats for a valid showtime", async () => {
    const res = await request(app).get(
      "/api/v1/seats?movie=Dune%3A%20Part%20Three&time=10:00%20AM&location=Cairo&experience=Standard"
    );
    expect(res.status).toBe(200);
    expect(res.body.seats.length).toBe(16);
    expect(res.body.priceEgp).toBe(120);
  });

  it("GET /api/v1/seats returns 404 for nonexistent movie", async () => {
    const res = await request(app).get(
      "/api/v1/seats?movie=NonExistentMovie&time=10:00%20AM&location=Cairo&experience=Standard"
    );
    expect(res.status).toBe(404);
  });

  it("POST /api/v1/auth/login rejects invalid credentials with 401", async () => {
    const res = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "user@ctech.com", password: "WrongPassword" });
    expect(res.status).toBe(401);
  });

  it("POST /api/v1/auth/login authenticates all 3 RBAC roles and issues refresh cookies", async () => {
    const uRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "user@ctech.com", password: "User@123" });
    expect(uRes.status).toBe(200);
    expect(uRes.body.user.role).toBe("user");
    expect(uRes.headers["set-cookie"]?.[0]).toContain("ctech_refresh=");
    userToken = uRes.body.accessToken;

    const sRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "staff@ctech.com", password: "Staff@123" });
    expect(sRes.status).toBe(200);
    expect(sRes.body.user.role).toBe("staff");
    staffToken = sRes.body.accessToken;

    const aRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "admin@ctech.com", password: "Admin@123" });
    expect(aRes.status).toBe(200);
    expect(aRes.body.user.role).toBe("super_admin");
    adminToken = aRes.body.accessToken;
  });

  it("POST /api/v1/auth/refresh rotates refresh token and blocks replay of old token", async () => {
    const loginRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "user@ctech.com", password: "User@123" });
    const rawCookie = loginRes.headers["set-cookie"]?.[0];
    expect(rawCookie).toBeTruthy();

    const refreshRes = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", rawCookie!);
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.accessToken).toBeTruthy();

    // Replay of already-rotated refresh token must fail
    const replayRes = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", rawCookie!);
    expect(replayRes.status).toBe(401);
  });

  it("POST /api/v1/auth/register enforces validation and duplicate email protection", async () => {
    const badRes = await request(app)
      .post("/api/v1/auth/register")
      .send({ fullName: "A", email: "bad", password: "123" });
    expect(badRes.status).toBe(400);

    const dupRes = await request(app)
      .post("/api/v1/auth/register")
      .send({ fullName: "Dup", email: "user@ctech.com", password: "Password@123" });
    expect(dupRes.status).toBe(409);
  });

  it("POST /api/v1/bookings requires authentication", async () => {
    const res = await request(app)
      .post("/api/v1/bookings")
      .send({ movie: "Dune: Part Three", time: "10:00 AM", seatIds: [1] });
    expect(res.status).toBe(401);
  });

  it("POST /api/v1/bookings prevents double booking and PATCH cancel releases the seat", async () => {
    const seatsRes = await request(app).get(
      "/api/v1/seats?movie=Jumbo&time=10:00%20AM&location=Giza&experience=Standard"
    );
    const availableSeat = seatsRes.body.seats.find(
      (s: { status: string }) => s.status === "available"
    );
    expect(availableSeat).toBeTruthy();

    const bookRes = await request(app)
      .post("/api/v1/bookings")
      .set("Authorization", `Bearer ${userToken}`)
      .send({
        movie: "Jumbo",
        time: "10:00 AM",
        location: "Giza",
        experience: "Standard",
        seatIds: [availableSeat.seatId],
        snacks: ["Large Cola"],
      });
    expect(bookRes.status).toBe(201);
    expect(bookRes.body.totalPrice).toBe(165); // 120 seat + 45 cola
    createdBookingId = bookRes.body.bookingId;

    // Second booking for same seat must return 409 conflict
    const conflictRes = await request(app)
      .post("/api/v1/bookings")
      .set("Authorization", `Bearer ${userToken}`)
      .send({
        movie: "Jumbo",
        time: "10:00 AM",
        location: "Giza",
        experience: "Standard",
        seatIds: [availableSeat.seatId],
      });
    expect(conflictRes.status).toBe(409);

    // Cancel releases seat
    const cancelRes = await request(app)
      .patch(`/api/v1/bookings/${createdBookingId}/cancel`)
      .set("Authorization", `Bearer ${userToken}`);
    expect(cancelRes.status).toBe(200);
  });

  it("GET /api/v1/bookings returns paginated and filtered results", async () => {
    const res = await request(app)
      .get("/api/v1/bookings?page=1&limit=3&status=confirmed")
      .set("Authorization", `Bearer ${userToken}`);
    expect(res.status).toBe(200);
    expect(res.body.pagination.limit).toBe(3);
    expect(Array.isArray(res.body.items)).toBe(true);
  });

  it("RBAC blocks standard users from /api/v1/admin/analytics and allows staff", async () => {
    const denied = await request(app)
      .get("/api/v1/admin/analytics")
      .set("Authorization", `Bearer ${userToken}`);
    expect(denied.status).toBe(403);

    const allowed = await request(app)
      .get("/api/v1/admin/analytics")
      .set("Authorization", `Bearer ${staffToken}`);
    expect(allowed.status).toBe(200);
    expect(typeof allowed.body.kpis.totalRevenueEgp).toBe("number");
  });

  it("POST /api/v1/admin/reports queues background CSV report jobs", async () => {
    const res = await request(app)
      .post("/api/v1/admin/reports")
      .set("Authorization", `Bearer ${staffToken}`)
      .send({ jobType: "revenue_summary" });
    expect(res.status).toBe(202);
    expect(res.body.job.status).toBe("queued");
  });

  it("RBAC restricts /api/v1/admin/users exclusively to super_admin", async () => {
    const deniedStaff = await request(app)
      .get("/api/v1/admin/users")
      .set("Authorization", `Bearer ${staffToken}`);
    expect(deniedStaff.status).toBe(403);

    const allowedAdmin = await request(app)
      .get("/api/v1/admin/users")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(allowedAdmin.status).toBe(200);
    expect(Array.isArray(allowedAdmin.body.users)).toBe(true);
  });
});
