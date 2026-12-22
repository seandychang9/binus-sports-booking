import { PrismaClient, UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const userPasswordHash = await bcrypt.hash("binus123", 10);
  const adminPasswordHash = await bcrypt.hash("admin123", 10);

  const users = [
    {
      campusId: "2702100001",
      email: "celvin.saputra@binus.ac.id",
      fullName: "Celvin Aprilian Saputra",
      passwordHash: userPasswordHash,
      role: UserRole.STUDENT,
      studentNumber: "2702100001",
      isVerified: true,
    },
    {
      campusId: "2702100002",
      email: "seandy.chang@binus.ac.id",
      fullName: "Seandy Chang",
      passwordHash: userPasswordHash,
      role: UserRole.STUDENT,
      studentNumber: "2702100002",
      isVerified: true,
    },
    {
      campusId: "D1001",
      email: "budi.santoso@binus.ac.id",
      fullName: "Dr. Budi Santoso",
      passwordHash: userPasswordHash,
      role: UserRole.LECTURER,
      lecturerId: "D1001",
      isVerified: true,
    },
    {
      campusId: "S1001",
      email: "rina.wijaya@binus.ac.id",
      fullName: "Rina Wijaya",
      passwordHash: userPasswordHash,
      role: UserRole.STAFF,
      staffId: "S1001",
      isVerified: true,
    },
    {
      campusId: "2702999999",
      email: "unverified@binus.ac.id",
      fullName: "Unverified Student",
      passwordHash: userPasswordHash,
      role: UserRole.STUDENT,
      studentNumber: "2702999999",
      isVerified: false,
    },
    {
      campusId: "ADMIN01",
      email: "admin.sports@binus.ac.id",
      fullName: "Sports Facility Administrator",
      passwordHash: adminPasswordHash,
      role: UserRole.ADMIN,
      isVerified: true,
    },
    {
      campusId: "FM01",
      email: "manager.sports@binus.ac.id",
      fullName: "Malang Facility Manager",
      passwordHash: adminPasswordHash,
      role: UserRole.FACILITY_MANAGER,
      isVerified: true,
    },
  ];

  for (const user of users) {
    await prisma.user.upsert({
      where: { campusId: user.campusId },
      update: {
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        studentNumber: user.studentNumber ?? null,
        lecturerId: user.lecturerId ?? null,
        staffId: user.staffId ?? null,
        isVerified: user.isVerified,
      },
      create: user,
    });
  }

  const facilities = [
    {
      code: "FAC-BASKETBALL",
      name: "Basketball",
      type: "Indoor Court",
      description: "BINUS University Malang Multipurpose Hall – Basketball Court",
      isActive: true,
    },
    {
      code: "FAC-FUTSAL",
      name: "Futsal",
      type: "Indoor Court",
      description: "BINUS University Malang Multipurpose Hall – Futsal Court",
      isActive: true,
    },
    {
      code: "FAC-VOLLEYBALL",
      name: "Volleyball",
      type: "Indoor Court",
      description: "BINUS University Malang Multipurpose Hall – Volleyball Court",
      isActive: true,
    },
    {
      code: "FAC-BADMINTON",
      name: "Badminton",
      type: "Indoor Court",
      description: "BINUS University Malang Multipurpose Hall – Badminton Court",
      isActive: true,
    },
  ];

  for (const facility of facilities) {
    await prisma.sportsFacility.upsert({
      where: { code: facility.code },
      update: {
        name: facility.name,
        type: facility.type,
        description: facility.description,
        isActive: facility.isActive,
      },
      create: facility,
    });
  }

  await prisma.schedule.upsert({
    where: { scopeKey: "DEFAULT" },
    update: {
      openingTime: "06:00",
      closingTime: "19:00",
      slotDuration: 60,
      isClosed: false,
    },
    create: {
      scopeKey: "DEFAULT",
      openingTime: "06:00",
      closingTime: "19:00",
      slotDuration: 60,
      isClosed: false,
    },
  });

  console.log("Seed completed: 7 users, 4 facilities, and DEFAULT schedule (06:00-19:00).");
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
