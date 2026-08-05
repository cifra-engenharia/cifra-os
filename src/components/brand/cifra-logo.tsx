import Image from "next/image";

type CifraLogoProps = {
  alt?: string;
  className?: string;
  preload?: boolean;
};

export function CifraLogo({
  alt = "Logo da CIFRA",
  className = "h-8 w-auto object-contain",
  preload = false,
}: CifraLogoProps) {
  return (
    <Image
      src="/images/logo-cifra-transparent.png"
      alt={alt}
      width={510}
      height={589}
      sizes="32px"
      className={className}
      preload={preload}
    />
  );
}
