import { Background } from "@/components/Background";
import { Scene3D } from "@/components/Scene3D";
import { MusicPlayer } from "@/components/MusicPlayer";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <Scene3D />
      <Background />
      <Header />
      <main className="relative z-10 mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
      <Footer />
      <MusicPlayer />
    </div>
  );
}
