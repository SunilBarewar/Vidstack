import { VideoUploader } from "@/features/uploads/components/VideoUploader";

export function App() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-6 px-4 py-10">
      <div className="flex flex-col gap-3">
        <h1 className="text-4xl font-bold tracking-tight">VidStack</h1>
        <p className="text-lg text-gray-600">
          Upload a video and transcode it into different formats.
        </p>
      </div>
      <VideoUploader />
    </main>
  );
}
