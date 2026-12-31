import mongoose from "mongoose";

export async function connectDB() {
	try {
		await mongoose.connect(process.env.MONGODB_URI, {
			maxPoolSize: 10,
			serverSelectionTimeoutMS: 10000,
		});
	} catch (error) {
		console.error("Database connection failed", error.name);
		process.exit(1);
	}
}
