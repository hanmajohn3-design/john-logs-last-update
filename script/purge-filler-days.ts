import { getCollection } from "../server/railway_db";

const col = await getCollection("days");

// List ALL documents to understand what we have
const all = await col.find({}).toArray();
console.log("Total days in MongoDB:", all.length);

const fillerExercises = ["Full body workout", "Single Dummy Exercise - 3x10"];

const toDelete = all.filter(d =>
  d.exercises?.length === 1 && fillerExercises.includes(d.exercises[0])
);

console.log("Filler days to delete:", toDelete.length);
toDelete.forEach(d => console.log(`  → dayNumber:${d.dayNumber}  exercises:${d.exercises[0]}`));

if (toDelete.length > 0) {
  const ids = toDelete.map(d => d._id);
  const { ObjectId } = await import("mongodb");
  const result = await col.deleteMany({ _id: { $in: ids } });
  console.log(`✓ Deleted ${result.deletedCount} filler day(s)`);
} else {
  console.log("No filler days found - maybe already deleted or stored differently.");
  
  // Show first few exercises from each day for debugging
  console.log("\nAll days:");
  all.forEach(d => console.log(`  Day ${d.dayNumber}: [${d.exercises?.slice(0,2).join(", ")}]`));
}

process.exit(0);
