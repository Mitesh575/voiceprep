"use client";

export function BackdropLayer() {
  return (
    <>
      <div
        aria-hidden="true"
        className="fixed inset-0 -z-20 pointer-events-none bg-[#f4efe6] bg-cover bg-center bg-no-repeat opacity-28 mix-blend-multiply"
        style={{ backgroundImage: "url('/bg-scripts.jpg')" }}
      />
      <div
        aria-hidden="true"
        className="fixed inset-0 -z-10 pointer-events-none"
        style={{
          background:
            "radial-gradient(ellipse at 50% 38%, rgba(244, 239, 230, 0.72) 0%, rgba(244, 239, 230, 0.28) 60%, rgba(236, 229, 216, 0.62) 100%)",
        }}
      />
    </>
  );
}
