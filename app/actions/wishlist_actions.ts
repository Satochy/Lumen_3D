'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { activeProducts, serializeProduct, type PublicProduct } from '@/lib/product_helpers'

export interface WishlistActionResponse<T = undefined> {
  success: boolean
  data?: T
  error?: string | null
  requiresAuth?: boolean
}

const productIdSchema = z.string().trim().uuid('Identificador de produto inválido.')

/**
 * Retorna os IDs dos produtos ativos salvos na Lista de Desejos do usuário autenticado.
 * Para visitantes não autenticados, retorna lista vazia sem erro.
 */
export async function getWishlistProductIdsAction(): Promise<WishlistActionResponse<string[]>> {
  const user = await getCurrentUser()
  if (!user) {
    return { success: true, data: [], error: null }
  }

  try {
    const items = await prisma.wishlistItem.findMany({
      where: {
        userId: user.id,
        product: activeProducts,
      },
      select: { productId: true },
      orderBy: { createdAt: 'desc' },
    })

    return {
      success: true,
      data: items.map((item) => item.productId),
      error: null,
    }
  } catch (error) {
    console.error('Erro ao buscar IDs da lista de desejos:', error)
    return {
      success: false,
      data: [],
      error: 'Não foi possível carregar sua lista de desejos.',
    }
  }
}

/**
 * Alterna (adiciona ou remove) um produto ativo na Lista de Desejos do cliente logado.
 */
export async function toggleWishlistItemAction(
  productId: string
): Promise<WishlistActionResponse<{ productId: string; isWishlisted: boolean }>> {
  const user = await getCurrentUser()
  if (!user) {
    return {
      success: false,
      error: 'Faça login para salvar produtos na sua Lista de Desejos.',
      requiresAuth: true,
    }
  }

  const parsed = productIdSchema.safeParse(productId)
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? 'Produto inválido.',
    }
  }

  const validProductId = parsed.data

  try {
    const existing = await prisma.wishlistItem.findUnique({
      where: {
        userId_productId: {
          userId: user.id,
          productId: validProductId,
        },
      },
      select: {
        id: true,
        product: { select: { slug: true } },
      },
    })

    if (existing) {
      await prisma.wishlistItem.deleteMany({
        where: {
          userId: user.id,
          productId: validProductId,
        },
      })

      revalidatePath('/profile/wishlist')
      revalidatePath('/marketplace')
      if (existing.product?.slug) {
        revalidatePath(`/marketplace/${existing.product.slug}`)
      }

      return {
        success: true,
        data: { productId: validProductId, isWishlisted: false },
        error: null,
      }
    }

    const activeProduct = await prisma.product.findFirst({
      where: {
        id: validProductId,
        ...activeProducts,
      },
      select: { id: true, slug: true },
    })

    if (!activeProduct) {
      return {
        success: false,
        error: 'Produto não encontrado ou indisponível no catálogo.',
      }
    }

    await prisma.wishlistItem.upsert({
      where: {
        userId_productId: {
          userId: user.id,
          productId: activeProduct.id,
        },
      },
      create: {
        userId: user.id,
        productId: activeProduct.id,
      },
      update: {},
    })

    revalidatePath('/profile/wishlist')
    revalidatePath('/marketplace')
    revalidatePath(`/marketplace/${activeProduct.slug}`)

    return {
      success: true,
      data: { productId: activeProduct.id, isWishlisted: true },
      error: null,
    }
  } catch (error) {
    console.error('Erro ao alternar item na lista de desejos:', error)
    return {
      success: false,
      error: 'Erro ao atualizar sua lista de desejos. Tente novamente.',
    }
  }
}

/**
 * Remove explicitamente um produto da Lista de Desejos do usuário logado (IDOR-safe).
 */
export async function removeWishlistItemAction(
  productId: string
): Promise<WishlistActionResponse<{ productId: string }>> {
  const user = await getCurrentUser()
  if (!user) {
    return {
      success: false,
      error: 'Faça login para gerenciar sua Lista de Desejos.',
      requiresAuth: true,
    }
  }

  const parsed = productIdSchema.safeParse(productId)
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? 'Produto inválido.',
    }
  }

  const validProductId = parsed.data

  try {
    await prisma.wishlistItem.deleteMany({
      where: {
        userId: user.id,
        productId: validProductId,
      },
    })

    revalidatePath('/profile/wishlist')
    revalidatePath('/marketplace')

    return {
      success: true,
      data: { productId: validProductId },
      error: null,
    }
  } catch (error) {
    console.error('Erro ao remover item da lista de desejos:', error)
    return {
      success: false,
      error: 'Não foi possível remover o item da sua lista de desejos.',
    }
  }
}

/**
 * Retorna todos os produtos ativos salvos na Lista de Desejos do cliente autenticado,
 * já serializados (sem Prisma.Decimal) para uso seguro em Client Components.
 */
export async function getUserWishlistProductsAction(): Promise<
  WishlistActionResponse<PublicProduct[]>
> {
  const user = await getCurrentUser()
  if (!user) {
    return {
      success: false,
      data: [],
      error: 'Autenticação necessária.',
      requiresAuth: true,
    }
  }

  try {
    const rows = await prisma.wishlistItem.findMany({
      where: {
        userId: user.id,
        product: activeProducts,
      },
      orderBy: { createdAt: 'desc' },
      include: {
        product: true,
      },
    })

    return {
      success: true,
      data: rows.map((row) => serializeProduct(row.product)),
      error: null,
    }
  } catch (error) {
    console.error('Erro ao carregar produtos da lista de desejos:', error)
    return {
      success: false,
      data: [],
      error: 'Não foi possível carregar os itens da sua lista de desejos.',
    }
  }
}
