import Cart_Button from '@/components/cart/Cart_Button'
import Wishlist_Header_Button from '@/components/wishlist/Wishlist_Header_Button'

interface HeaderShopActionsProps {
  userId?: string | null
}

export default function Header_Shop_Actions({ userId = null }: HeaderShopActionsProps) {
  return (
    <>
      <Cart_Button />
      <Wishlist_Header_Button userId={userId} />
    </>
  )
}
