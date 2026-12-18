
"use client";

const paymentMethods = [
  {
    name: "bKash",
    image: "/images/bkash-logo.png",
    description:
      "Enjoy affordable document upload facilities with bKash. Upload multiple financial documents at a very low cost.",
    color: "#E2136E",
  },
  {
    name: "Nagad",
    image: "/images/nogod-logo.png",
    description:
      "Use Nagad for convenient and budget-friendly document upload facilities. Get access to multiple document uploads at a low cost.",
    color: "#F7941D",
  },
  {
    name: "Upay",
    image: "/images/upay-pic.png",
    description:
      "Access affordable document upload services with Upay. Our flexible facilities make document management easier and more convenient.",
    color: "#003B8E",
  },
  {
    name: "Rocket",
    image: "/images/rocket-pic.png",
    description:
      "Enjoy convenient document upload facilities with Rocket. Upload multiple documents at an affordable price.",
    color: "#8B2B8F",
  },
];

export default function PaymentFacilities() {
  return (
    <section className="w-full py-20 px-5 bg-emerald-50">
      <div className="max-w-7xl mx-auto">

        {/* Section Heading */}
        <div className="text-center mb-14">
          <span className="text-sm font-semibold tracking-widest uppercase text-blue-600">
            Affordable & Flexible
          </span>

          <h2 className="text-3xl md:text-4xl font-bold text-slate-900 mt-3">
            Flexible Payment Facilities
          </h2>

          <p className="text-slate-500 max-w-2xl mx-auto mt-4 text-base md:text-lg">
            Choose your preferred mobile financial service and enjoy
            affordable document upload facilities every month.
          </p>
        </div>

        {/* Payment Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-7">

          {paymentMethods.map((method) => (
            <div
              key={method.name}
              className="group bg-white rounded-2xl overflow-hidden
              border border-slate-200 shadow-sm
              hover:shadow-xl hover:-translate-y-2
              transition-all duration-300"
            >

              {/* Image Section */}
              <div
                className="h-48 flex items-center justify-center
                bg-white p-8 border-b border-slate-100"
                style={{
                  borderTop: `4px solid ${method.color}`,
                }}
              >
                <img
                  src={method.image}
                  alt={`${method.name} payment`}
                  className="max-w-full max-h-28 object-contain
                  group-hover:scale-110 transition-transform duration-300"
                />
              </div>

              {/* Description Section */}
              <div className="p-6 text-center">

                {/* Payment Method Name */}
                <h3
                  className="text-xl font-bold mb-3"
                  style={{ color: method.color }}
                >
                  {method.name}
                </h3>

                {/* Description - Sky Blue */}
                <p className="text-sm leading-7 text-sky-500">
                  {method.description}
                </p>

                <div className="mt-5 pt-4 border-t border-slate-100">
                  <span className="text-xs font-semibold text-green-600">
                    Affordable Monthly Facilities
                  </span>
                </div>

              </div>
            </div>
          ))}

        </div>

        {/* Bottom Information */}
        <div className="mt-12 text-center">
          <p className="text-sm text-slate-500">
            Flexible monthly facilities • Affordable pricing •
            Multiple document uploads
          </p>
        </div>

      </div>
    </section>
  );
}
