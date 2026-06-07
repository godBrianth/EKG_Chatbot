import { Link } from "@tanstack/react-router"
import { BrainCircuit } from "lucide-react"

import { cn } from "@/lib/utils"

interface LogoProps {
  variant?: "full" | "icon" | "responsive"
  className?: string
  asLink?: boolean
}

export function Logo({
  variant = "full",
  className,
  asLink = true,
}: LogoProps) {
  const content =
    variant === "responsive" ? (
      <>
        <div
          className={cn(
            "flex items-center gap-2 group-data-[collapsible=icon]:hidden",
            className,
          )}
        >
          <div className="bg-gradient-to-tr from-primary to-accent p-1.5 rounded-lg shadow-sm">
            <BrainCircuit className="w-5 h-5 text-white" />
          </div>
          <span className="font-bold text-lg tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-foreground to-foreground/70">
            EKG Bot
          </span>
        </div>
        <div
          className={cn(
            "hidden group-data-[collapsible=icon]:flex items-center justify-center",
            className,
          )}
        >
          <div className="bg-gradient-to-tr from-primary to-accent p-1.5 rounded-lg shadow-sm">
            <BrainCircuit className="w-5 h-5 text-white" />
          </div>
        </div>
      </>
    ) : (
      <div className={cn("flex items-center gap-2", className)}>
        <div className="bg-gradient-to-tr from-primary to-accent p-1.5 rounded-lg shadow-sm">
          <BrainCircuit className="w-5 h-5 text-white" />
        </div>
        {variant === "full" && (
          <span className="font-bold text-lg tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-foreground to-foreground/70">
            EKG Bot
          </span>
        )}
      </div>
    )

  if (!asLink) {
    return content
  }

  return <Link to="/chat">{content}</Link>
}
