// vendor block — pre-existing lint issue, not introduced by this project
import { Star } from "lucide-react";
import { Avatar, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { cn } from "@blueprint/utils";

interface Hero7Props {
  heading?: string;
  description?: string;
  button?: {
    text: string;
    url: string;
    className?: string;
  };
  reviews?: {
    count: number;
    rating?: number;
    avatars: {
      src: string;
      alt: string;
    }[];
  };
  className?: string;
}

const Hero7 = ({
  heading = "A Collection of Components Built With Shadcn & Tailwind",
  description = "Finely crafted components built with React, Tailwind and Shadcn UI. Developers can copy and paste these blocks directly into their project.",
  button,
  reviews,
  className,
}: Hero7Props) => {
  const showReviews = reviews != null && reviews.count > 0 && reviews.avatars.length > 0;

  return (
    <section className={cn("py-32", className)}>
      <div className="container text-center">
        <div className="mx-auto flex max-w-5xl flex-col gap-6">
          <h1 className="text-3xl font-semibold lg:text-6xl">{heading}</h1>
          <p className="text-muted-foreground text-balance lg:text-lg">{description}</p>
        </div>
        {button != null ? (
          <Button asChild size="lg" className="mt-10 min-h-11 min-w-36 px-6">
            <a href={button.url} className={button.className}>
              {button.text}
            </a>
          </Button>
        ) : null}
        {showReviews ? (
          <div className="mx-auto mt-10 flex w-full max-w-xl flex-col items-center justify-center gap-4 sm:flex-row sm:gap-6">
            <span className="inline-flex items-center justify-center -space-x-4">
              {reviews.avatars.map((avatar, index) => (
                <Avatar key={index} className="size-14 border">
                  <AvatarImage src={avatar.src} alt={avatar.alt} />
                </Avatar>
              ))}
            </span>
            <div className="flex flex-col items-center text-center">
              <div className="flex items-center justify-center gap-1">
                {[...Array(5)].map((_, index) => (
                  <Star
                    key={index}
                    className="fill-warning text-warning size-5"
                    aria-hidden="true"
                  />
                ))}
                <span className="ml-1 font-semibold">{reviews.rating?.toFixed(1)}</span>
              </div>
              <p className="text-muted-foreground mt-1 text-center font-medium">
                from {reviews.count}+ reviews
              </p>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
};

export { Hero7 };
