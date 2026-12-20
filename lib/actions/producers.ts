"use server"

import { revalidatePath } from "next/cache"
import mongoose from "mongoose"
import { z } from "zod"

import { requireAdminUser, requireAuthUser } from "@/lib/auth/clerk"
import { connectDB } from "@/lib/db/mongodb"
import { refreshMonetisation, serializeProducer, type ProducerSummary } from "@/lib/marketplace/producers"
import { actionError, fail, ok, type ActionResult } from "@/lib/marketplace/result"
import { slugify } from "@/lib/utils"
import VisionFollow from "@/models/VisionFollow"
import VisionProducer from "@/models/VisionProducer"

const applySchema = z.object({
  channelName: z.string().trim().min(2, "Channel name is too short").max(80),
  bio: z.string().trim().max(1_000).default(""),
  country: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, "Pick a country")
    .or(z.literal("")),
  acceptTerms: z.literal(true, { errorMap: () => ({ message: "Accept the producer terms" }) }),
})

/** Sign up as a producer. Re-applying after a rejection resets the review. */
export async function applyAsProducer(
  input: z.input<typeof applySchema>,
): Promise<ActionResult<ProducerSummary>> {
  try {
    const user = await requireAuthUser()
    const parsed = applySchema.parse(input)
    await connectDB()

    const existing = await VisionProducer.findOne({ authUserId: user.userId })
    if (existing && (existing.status === "approved" || existing.status === "suspended")) {
      return fail("You already have a producer channel.")
    }

    const baseSlug = slugify(parsed.channelName) || "producer"
    let slug = existing?.slug ?? baseSlug
    if (!existing) {
      for (let i = 2; await VisionProducer.exists({ slug }); i++) slug = `${baseSlug}-${i}`
    }

    const doc = await VisionProducer.findOneAndUpdate(
      { authUserId: user.userId },
      {
        $set: {
          channelName: parsed.channelName,
          bio: parsed.bio,
          country: parsed.country,
          email: user.email,
          avatarUrl: user.imageUrl,
          status: "applied",
          reviewNote: "",
        },
        $setOnInsert: { authUserId: user.userId, slug },
      },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
    )
    revalidatePath("/studio")
    revalidatePath("/admin/producers")
    return ok(serializeProducer(doc))
  } catch (error) {
    return actionError(error, "applyAsProducer")
  }
}

const reviewSchema = z.object({
  producerId: z.string().refine((v) => mongoose.isValidObjectId(v), "Bad id"),
  decision: z.enum(["approve", "reject", "suspend", "reinstate"]),
  note: z.string().trim().max(1_000).default(""),
  customCommissionPct: z.number().min(0).max(100).nullable().optional(),
})

export async function reviewProducer(
  input: z.input<typeof reviewSchema>,
): Promise<ActionResult<ProducerSummary>> {
  try {
    const admin = await requireAdminUser()
    const parsed = reviewSchema.parse(input)
    await connectDB()
    const status =
      parsed.decision === "approve" || parsed.decision === "reinstate"
        ? "approved"
        : parsed.decision === "reject"
          ? "rejected"
          : "suspended"
    const set: Record<string, unknown> = {
      status,
      reviewNote: parsed.note,
      reviewedBy: admin.userId,
      reviewedAt: new Date(),
    }
    if (parsed.customCommissionPct !== undefined) set.customCommissionPct = parsed.customCommissionPct
    const doc = await VisionProducer.findByIdAndUpdate(parsed.producerId, { $set: set }, { returnDocument: "after" })
    if (!doc) return fail("Producer not found")
    revalidatePath("/admin/producers")
    revalidatePath(`/producer/${doc.slug}`)
    return ok(serializeProducer(doc))
  } catch (error) {
    return actionError(error, "reviewProducer")
  }
}

/** Follow or unfollow a producer. Keeps followerCount in step and may unlock monetisation. */
export async function setFollowing(
  producerId: string,
  follow: boolean,
): Promise<ActionResult<{ following: boolean; followerCount: number }>> {
  try {
    const user = await requireAuthUser()
    if (!mongoose.isValidObjectId(producerId)) return fail("Bad id")
    await connectDB()
    const producer = await VisionProducer.findById(producerId, { authUserId: 1, slug: 1, status: 1 })
    if (!producer || producer.status !== "approved") return fail("Producer not found")
    if (producer.authUserId === user.userId) return fail("You can't follow your own channel.")

    let delta = 0
    if (follow) {
      try {
        await VisionFollow.create({ followerUserId: user.userId, producerId })
        delta = 1
      } catch (error) {
        if ((error as { code?: number }).code !== 11000) throw error
      }
    } else {
      const res = await VisionFollow.deleteOne({ followerUserId: user.userId, producerId })
      delta = res.deletedCount > 0 ? -1 : 0
    }
    const updated = delta
      ? await VisionProducer.findByIdAndUpdate(producerId, { $inc: { followerCount: delta } }, { returnDocument: "after" })
      : await VisionProducer.findById(producerId)
    if (delta > 0) await refreshMonetisation(producerId)
    revalidatePath(`/producer/${producer.slug}`)
    return ok({ following: follow, followerCount: Math.max(0, updated?.followerCount ?? 0) })
  } catch (error) {
    return actionError(error, "setFollowing")
  }
}
