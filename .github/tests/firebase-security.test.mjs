import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds
} from "@firebase/rules-unit-testing";

import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc
} from "firebase/firestore";

import {
  getBytes,
  ref,
  uploadBytes
} from "firebase/storage";

const PROJECT_ID = "demo-fazara-security";
const FULL_NAME = "محمد أحمد سليمان رمضان";
const PHONE = {
  member1: "+201000000001",
  member2: "+201000000002",
  pendingMember: "+201000000005",
  reviewer1: "+201000000003",
  admin1: "+201000000004"
};

const firestoreRulesFile = process.env.FIRESTORE_RULES_FILE || "firestore.rules";
const firestoreRules = readFileSync(firestoreRulesFile, "utf8");
const storageRules = readFileSync("storage.rules", "utf8");

let testEnv;

function auth(uid) {
  return testEnv.authenticatedContext(uid, {
    phone_number: PHONE[uid]
  });
}

function userProfile(uid, role) {
  return {
    uid,
    displayName: FULL_NAME,
    fullName: FULL_NAME,
    nameParts: ["محمد", "أحمد", "سليمان", "رمضان"],
    phoneNumber: PHONE[uid],
    phoneVerified: true,
    nameConfirmed: true,
    linkMode: "self",
    linkStatus: "linked",
    mappedPersonId: "root",
    mappedPersonName: "سليمان",
    treePersonId: "root",
    fatherPersonId: "",
    role,
    createdAtIso: "2026-12-21T00:00:00.000Z"
  };
}

async function seedDatabase() {
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();

    await setDoc(doc(db, "fazara_members", "root"), {
      id: "root",
      name: "سليمان",
      parentId: "",
      role: "root"
    });

    // Represents a legacy record before phone/address migration.
    await setDoc(doc(db, "fazara_members", "legacy"), {
      id: "legacy",
      name: "محمد",
      parentId: "root",
      role: "member",
      phone: "+201055500001",
      address: "عنوان خاص",
      note: "ملاحظة خاصة"
    });

    for (const [uid, role] of [
      ["member1", "member"],
      ["member2", "member"],
      ["reviewer1", "reviewer"],
      ["admin1", "admin"]
    ]) {
      await setDoc(doc(db, "fazara_review_users", uid), userProfile(uid, role));
    }

    await setDoc(doc(db, "fazara_review_users", "pendingMember"), {
      ...userProfile("pendingMember", "member"),
      linkMode: "father",
      linkStatus: "pending_parent_review",
      fatherPersonId: "root"
    });

    await setDoc(doc(db, "fazara_member_private", "root"), {
      id: "root",
      phone: "+201055500001",
      address: "عنوان خاص",
      note: "ملاحظة خاصة"
    });

    await setDoc(doc(db, "fazara_logs", "log1"), {
      id: "log1",
      editor: FULL_NAME,
      detail: "تم تعديل بيانات الفرد",
      ts: 1
    });

    await setDoc(doc(db, "fazara_audit_events", "audit1"), {
      id: "audit1",
      actorUid: "admin1",
      actorName: FULL_NAME,
      type: "tree_edit",
      detail: "تعديل إداري",
      ts: 1
    });

    await setDoc(doc(db, "fazara_name_reviews", "root__name__member1"), {
      id: "root__name__member1",
      personId: "root",
      personNameSnapshot: "سليمان",
      fieldKey: "name",
      fieldTitle: "صحة الاسم",
      currentValueSnapshot: "سليمان",
      reviewerUid: "member1",
      reviewerName: FULL_NAME,
      vote: "correct",
      comment: "",
      suggestedValue: "",
      reason: "",
      createdAt: "2026-12-21T00:00:00.000Z",
      updatedAt: "2026-12-21T00:00:00.000Z",
      updatedAtIso: "2026-12-21T00:00:00.000Z"
    });

    await setDoc(doc(db, "fazara_name_evidence", "evidence1"), {
      id: "evidence1",
      personId: "root",
      personNameSnapshot: "سليمان",
      fieldKey: "name",
      fieldTitle: "صحة الاسم",
      sourceType: "document",
      title: "صورة شهادة",
      description: "نسخة للمراجعة",
      ownerUid: "member1",
      ownerName: FULL_NAME,
      storagePath: "fazara-review-evidence/member1/root/name/proof.pdf",
      fileName: "proof.pdf",
      contentType: "application/pdf",
      size: 4,
      createdAt: "2026-12-21T00:00:00.000Z",
      createdAtIso: "2026-12-21T00:00:00.000Z"
    });

    await setDoc(doc(db, "fazara_name_correction_requests", "root__name__member1"), {
      id: "root__name__member1",
      personId: "root",
      personNameSnapshot: "سليمان",
      fieldKey: "name",
      fieldTitle: "صحة الاسم",
      oldValue: "سليمان",
      proposedValue: "سليمان",
      reason: "طلب مراجعة",
      proposerUid: "member1",
      proposerName: FULL_NAME,
      status: "pending",
      createdAt: "2026-12-21T00:00:00.000Z",
      updatedAt: "2026-12-21T00:00:00.000Z",
      updatedAtIso: "2026-12-21T00:00:00.000Z"
    });

    await setDoc(doc(db, "fazara_name_review_status", "root"), {
      personId: "root",
      status: "unreviewed",
      reviewedByUid: "admin1",
      reviewedByName: FULL_NAME
    });
  });
}

describe("Fazara Firebase security rules", () => {
  before(async () => {
    testEnv = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: {
        host: "127.0.0.1",
        port: 8080,
        rules: firestoreRules
      },
      storage: {
        host: "127.0.0.1",
        port: 9199,
        rules: storageRules
      }
    });
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
    await testEnv.clearStorage();
    await seedDatabase();
  });

  after(async () => {
    if (testEnv) await testEnv.cleanup();
  });

  it("keeps public reads to genealogy-only records", async () => {
    const guestDb = testEnv.unauthenticatedContext().firestore();
    const adminDb = auth("admin1").firestore();

    await assertSucceeds(getDoc(doc(guestDb, "fazara_members", "root")));
    await assertFails(getDoc(doc(guestDb, "fazara_members", "legacy")));
    await assertSucceeds(getDoc(doc(adminDb, "fazara_members", "legacy")));
  });

  it("blocks visitors and members from writing the canonical tree", async () => {
    const guestDb = testEnv.unauthenticatedContext().firestore();
    const memberDb = auth("member1").firestore();
    const adminDb = auth("admin1").firestore();

    await assertFails(setDoc(doc(guestDb, "fazara_members", "guest"), {
      id: "guest", name: "زائر", parentId: "root", role: "member"
    }));

    await assertFails(updateDoc(doc(memberDb, "fazara_members", "root"), {
      name: "اسم معدل"
    }));

    await assertFails(setDoc(doc(adminDb, "fazara_members", "bad"), {
      id: "bad", name: "اسم", parentId: "root", role: "member", phone: "+201055500001"
    }));

    await assertSucceeds(setDoc(doc(adminDb, "fazara_members", "new"), {
      id: "new", name: "عضو جديد", parentId: "root", role: "member"
    }));
  });

  it("keeps private contact records admin-only", async () => {
    const guestDb = testEnv.unauthenticatedContext().firestore();
    const memberDb = auth("member1").firestore();
    const reviewerDb = auth("reviewer1").firestore();
    const adminDb = auth("admin1").firestore();

    await assertFails(getDoc(doc(guestDb, "fazara_member_private", "root")));
    await assertFails(getDoc(doc(memberDb, "fazara_member_private", "root")));
    await assertFails(getDoc(doc(reviewerDb, "fazara_member_private", "root")));
    await assertSucceeds(getDoc(doc(adminDb, "fazara_member_private", "root")));
  });

  it("does not let users read or change another user's account role", async () => {
    const memberDb = auth("member1").firestore();

    await assertSucceeds(getDoc(doc(memberDb, "fazara_review_users", "member1")));
    await assertFails(getDoc(doc(memberDb, "fazara_review_users", "member2")));

    await assertFails(updateDoc(doc(memberDb, "fazara_review_users", "member1"), {
      role: "admin"
    }));

    await assertFails(updateDoc(doc(memberDb, "fazara_review_users", "member1"), {
      displayName: "اسم مختلف"
    }));
  });

  it("allows a linked member to submit a review only under their verified profile name", async () => {
    const memberDb = auth("member1").firestore();
    const reviewRef = doc(memberDb, "fazara_name_reviews", "root__name__member1");

    await assertFails(setDoc(reviewRef, {
      id: "root__name__member1",
      personId: "root",
      personNameSnapshot: "سليمان",
      fieldKey: "name",
      fieldTitle: "صحة الاسم",
      currentValueSnapshot: "سليمان",
      reviewerUid: "member1",
      reviewerName: PHONE.member1,
      vote: "correct",
      comment: "",
      suggestedValue: "",
      reason: "",
      createdAt: "2026-12-21T00:00:00.000Z",
      updatedAt: "2026-12-21T00:00:00.000Z",
      updatedAtIso: "2026-12-21T00:00:00.000Z"
    }));

    await assertSucceeds(updateDoc(reviewRef, {
      vote: "unsure",
      comment: "لا أملك معلومة مؤكدة",
      suggestedValue: "",
      reason: "",
      updatedAt: "2026-12-21T01:00:00.000Z",
      updatedAtIso: "2026-12-21T01:00:00.000Z"
    }));
  });

  it("limits review, evidence, and correction reads to owners and reviewers", async () => {
    const member2Db = auth("member2").firestore();
    const reviewerDb = auth("reviewer1").firestore();
    const member1Db = auth("member1").firestore();

    await assertFails(getDoc(doc(member2Db, "fazara_name_reviews", "root__name__member1")));
    await assertFails(getDoc(doc(member2Db, "fazara_name_evidence", "evidence1")));
    await assertFails(getDoc(doc(member2Db, "fazara_name_correction_requests", "root__name__member1")));

    await assertSucceeds(getDoc(doc(member1Db, "fazara_name_reviews", "root__name__member1")));
    await assertSucceeds(getDoc(doc(reviewerDb, "fazara_name_reviews", "root__name__member1")));
    await assertSucceeds(getDoc(doc(reviewerDb, "fazara_name_evidence", "evidence1")));
    await assertSucceeds(getDoc(doc(reviewerDb, "fazara_name_correction_requests", "root__name__member1")));
  });

  it("allows members to propose corrections but not approve official status", async () => {
    const memberDb = auth("member1").firestore();
    const adminDb = auth("admin1").firestore();

    await assertSucceeds(setDoc(doc(memberDb, "fazara_name_correction_requests", "root__father__member1"), {
      id: "root__father__member1",
      personId: "root",
      personNameSnapshot: "سليمان",
      fieldKey: "father",
      fieldTitle: "اسم الأب",
      oldValue: "غير مسجل",
      proposedValue: "محمود",
      reason: "طلب مراجعة",
      proposerUid: "member1",
      proposerName: FULL_NAME,
      status: "pending",
      createdAt: "2026-12-21T00:00:00.000Z",
      updatedAt: "2026-12-21T00:00:00.000Z",
      updatedAtIso: "2026-12-21T00:00:00.000Z"
    }));

    await assertFails(setDoc(doc(memberDb, "fazara_name_review_status", "root"), {
      personId: "root",
      status: "verified",
      reviewedByUid: "member1",
      reviewedByName: FULL_NAME
    }));

    await assertSucceeds(setDoc(doc(adminDb, "fazara_name_review_status", "root"), {
      personId: "root",
      status: "verified",
      reviewedByUid: "admin1",
      reviewedByName: FULL_NAME
    }));
  });

  it("keeps father-linked pending accounts from reviewing a parent's record", async () => {
    const pendingDb = auth("pendingMember").firestore();

    await assertSucceeds(setDoc(doc(pendingDb, "fazara_member_add_requests", "pendingMember"), {
      id: "pendingMember",
      requestType: "add_child",
      proposerUid: "pendingMember",
      proposerName: FULL_NAME,
      fatherId: "root",
      fatherName: "سليمان",
      fullName: FULL_NAME,
      childName: FULL_NAME,
      status: "pending",
      createdAt: "2026-12-21T00:00:00.000Z",
      createdAtIso: "2026-12-21T00:00:00.000Z"
    }));

    await assertFails(setDoc(doc(pendingDb, "fazara_name_reviews", "root__name__pendingMember"), {
      id: "root__name__pendingMember",
      personId: "root",
      personNameSnapshot: "سليمان",
      fieldKey: "name",
      fieldTitle: "صحة الاسم",
      currentValueSnapshot: "سليمان",
      reviewerUid: "pendingMember",
      reviewerName: FULL_NAME,
      vote: "correct",
      comment: "",
      suggestedValue: "",
      reason: "",
      createdAt: "2026-12-21T00:00:00.000Z",
      updatedAt: "2026-12-21T00:00:00.000Z",
      updatedAtIso: "2026-12-21T00:00:00.000Z"
    }));
  });

  it("keeps detailed activity logs and audit events admin-only", async () => {
    const memberDb = auth("member1").firestore();
    const reviewerDb = auth("reviewer1").firestore();
    const adminDb = auth("admin1").firestore();

    await assertFails(getDoc(doc(memberDb, "fazara_logs", "log1")));
    await assertFails(getDoc(doc(reviewerDb, "fazara_logs", "log1")));
    await assertFails(getDoc(doc(reviewerDb, "fazara_audit_events", "audit1")));
    await assertSucceeds(getDoc(doc(adminDb, "fazara_logs", "log1")));
    await assertSucceeds(getDoc(doc(adminDb, "fazara_audit_events", "audit1")));
  });

  it("allows evidence uploads only by the linked owner, and reviewer reads", async () => {
    const ownerStorage = auth("member1").storage();
    const reviewerStorage = auth("reviewer1").storage();
    const otherStorage = auth("member2").storage();
    const filePath = "fazara-review-evidence/member1/root/name/proof.pdf";
    const fileRef = ref(ownerStorage, filePath);
    const bytes = new Uint8Array([0x25, 0x50, 0x44, 0x46]);
    const metadata = {
      contentType: "application/pdf",
      customMetadata: {
        ownerUid: "member1",
        personId: "root",
        fieldKey: "name"
      }
    };

    await assertSucceeds(uploadBytes(fileRef, bytes, metadata));
    await assertSucceeds(getBytes(ref(reviewerStorage, filePath)));
    await assertFails(getBytes(ref(otherStorage, filePath)));
  });
});
