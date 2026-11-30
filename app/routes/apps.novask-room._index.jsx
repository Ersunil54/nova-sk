
import { useLoaderData, useSearchParams } from "react-router";
import { authenticate } from "../shopify.server";
import { AppProxyProvider } from "@shopify/shopify-app-react-router/react";
import RoomCanvas from "../components/RoomCanvas";

export async function loader({ request }) {
  const appUrl = process.env.SHOPIFY_APP_URL;

  if (!appUrl) {
    throw new Response("SHOPIFY_APP_URL is not configured.", {
      status: 500,
    });
  }

  let admin;

  try {
    const auth = await authenticate.public.appProxy(request);
    admin = auth?.admin;
  } catch (error) {
    console.error("[NovaSK] App Proxy authentication failed:", error);

    return {
      appUrl,
      products: [],
      productLoadError:
        "Shopify authentication failed. Check the app installation and App Proxy settings.",
    };
  }

  if (!admin) {
    return {
      appUrl,
      products: [],
      productLoadError:
        "Shopify Admin access is unavailable. Check app installation and read_products permissions.",
    };
  }

  try {
    const response = await admin.graphql(`
      #graphql
      query NovaSKRoomProducts {
        products(first: 50, sortKey: TITLE) {
          edges {
            node {
              id
              title
              handle

              featuredImage {
                url
                altText
              }

              variants(first: 1) {
                edges {
                  node {
                    id
                    availableForSale
                  }
                }
              }

              priceRangeV2 {
                minVariantPrice {
                  amount
                  currencyCode
                }
              }

              media(first: 20) {
                edges {
                  node {
                    mediaContentType

                    ... on Model3d {
                      sources {
                        format
                        mimeType
                        url
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    `);

    const result = await response.json();

    if (!response.ok || result.errors?.length) {
      console.error("[NovaSK] Shopify GraphQL errors:", result.errors);

      return {
        appUrl,
        products: [],
        productLoadError:
          "Shopify could not load products. Check the VS Code terminal.",
      };
    }

    const products = (result.data?.products?.edges ?? [])
      .map(({ node }) => {
        const media = (node.media?.edges ?? []).map(
          ({ node: item }) => item
        );

        const modelMedia = media.find(
          (item) => item.mediaContentType === "MODEL_3D"
        );

        const sources = modelMedia?.sources ?? [];

        const glbSource =
          sources.find((source) => {
            const format = source.format?.toLowerCase() ?? "";
            const mime = source.mimeType?.toLowerCase() ?? "";

            return (
              format === "glb" ||
              mime.includes("model/gltf-binary")
            );
          }) ?? null;

        const usdzSource =
          sources.find((source) => {
            const format = source.format?.toLowerCase() ?? "";
            const mime = source.mimeType?.toLowerCase() ?? "";

            return (
              format === "usdz" ||
              mime.includes("model/vnd.usdz") ||
              mime.includes("model/usdz")
            );
          }) ?? null;

        const price = node.priceRangeV2?.minVariantPrice;
        const variant = node.variants?.edges?.[0]?.node;

        return {
          id: node.id,
          title: node.title,
          handle: node.handle,

          imageUrl: node.featuredImage?.url ?? "",
          imageAlt: node.featuredImage?.altText ?? node.title,

          price: price
            ? `${price.currencyCode} ${price.amount}`
            : "",

          variantId: variant?.id?.split("/").pop() ?? "",
          availableForSale: variant?.availableForSale ?? false,

          widthMeters: null,

          // 3D and AR model URLs
          modelUrl: glbSource?.url ?? "",
          modelFormat: glbSource?.format ?? "",
          usdzUrl: usdzSource?.url ?? "",
        };
      })
      .filter((product) => product.imageUrl);

    return {
      appUrl,
      products,
      productLoadError: "",
    };
  } catch (error) {
    console.error("[NovaSK] Product loader failed:", error);

    return {
      appUrl,
      products: [],
      productLoadError:
        "Unable to load Shopify products. Check the VS Code terminal.",
    };
  }
}

export default function NovaSKRoomRoute() {
  const { appUrl, products, productLoadError } = useLoaderData();
  const [searchParams] = useSearchParams();

  const productId = searchParams.get("product_id");
  const handle = searchParams.get("handle");

  return (
    <AppProxyProvider appUrl={appUrl}>
      <main>
        {productLoadError && (
          <p
            role="alert"
            style={{
              padding: 12,
              color: "#991b1b",
              background: "#fef2f2",
            }}
          >
            {productLoadError}
          </p>
        )}

        {productId && <span hidden>{productId}</span>}
        {handle && <span hidden>{handle}</span>}

        <RoomCanvas products={products} />
      </main>
    </AppProxyProvider>
  );
}
