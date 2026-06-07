import { Appearance } from "@/components/Common/Appearance"
import { Logo } from "@/components/Common/Logo"
import { Footer } from "./Footer"

interface AuthLayoutProps {
  children: React.ReactNode
}

export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2 bg-background">
      {/* Left Panel - Premium Hero Graphic */}
      <div className="dark relative hidden lg:flex lg:flex-col lg:items-start lg:justify-between p-12 overflow-hidden bg-zinc-950 text-foreground">
        <div className="absolute inset-0 bg-[url('/auth-bg.png')] bg-cover bg-center opacity-60 mix-blend-screen" />
        <div className="absolute inset-0 bg-gradient-to-b from-zinc-950/80 via-zinc-950/20 to-zinc-950/90" />
        <div className="absolute inset-0 bg-primary/10 mix-blend-overlay" />
        
        <div className="relative z-10">
          <Logo variant="full" className="h-12 scale-125 origin-top-left drop-shadow-md" asLink={false} />
        </div>

        <div className="relative z-10 max-w-lg mt-auto">
          <div className="inline-flex items-center rounded-full border border-white/10 bg-white/5 px-3 py-1 text-sm font-medium text-white backdrop-blur-md mb-6">
            ✨ Phiên bản mới 2.0
          </div>
          <h2 className="text-4xl font-extrabold tracking-tight mb-4 leading-[1.1] text-white">
            Khám phá lộ trình học tập cá nhân hóa của bạn.
          </h2>
          <p className="text-zinc-300 text-lg font-light leading-relaxed">
            EKG Chatbot kết hợp sức mạnh của <span className="font-semibold text-primary/80">Trí tuệ nhân tạo</span> và <span className="font-semibold text-primary/80">Knowledge Graph</span> để mang đến lời giải đáp chính xác nhất cho hành trình đại học của bạn.
          </p>
        </div>
      </div>

      {/* Right Panel - Form */}
      <div className="flex flex-col gap-4 p-6 md:p-10 relative bg-background/50 backdrop-blur-3xl">
        <div className="absolute top-6 right-6 z-20">
          <Appearance />
        </div>
        <div className="flex flex-1 items-center justify-center relative z-10">
          <div className="w-full max-w-sm">
            <div className="lg:bg-card/40 lg:backdrop-blur-2xl lg:border lg:border-border/50 lg:p-8 lg:rounded-3xl lg:shadow-2xl transition-all duration-500">
              <div className="lg:hidden mb-8 flex justify-center">
                 <Logo variant="full" className="h-12 scale-125" asLink={false} />
              </div>
              {children}
            </div>
          </div>
        </div>
        <div className="relative z-10">
          <Footer />
        </div>
      </div>
    </div>
  )
}
