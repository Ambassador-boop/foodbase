/**
 * The questions and answers shown on the public site.
 *
 * Every answer is written from the code or from the owner's facts, and nothing
 * else. Where the product does not do the thing a question asks about, the
 * question is not asked at all: a question with no honest answer is worse than
 * no question. The two that had to be left out are listed in the batch report.
 *
 * The withdrawal figures come from lib/withdrawal-policy.ts and the settlement
 * rule from lib/wat.ts, so a change to either one changes this copy too.
 */

import {
  FREE_WITHDRAWALS_PER_MONTH,
  OVERAGE_FEE_NGN,
  MIN_WITHDRAWAL_NGN,
} from '@/lib/withdrawal-policy'

export type FaqItem = {
  question: string
  answer: string
}

const naira = (value: number) => `₦${value.toLocaleString('en-NG')}`

const freeWithdrawals = FREE_WITHDRAWALS_PER_MONTH
const overageFee = naira(OVERAGE_FEE_NGN)
const minimumWithdrawal = naira(MIN_WITHDRAWAL_NGN)

/** How ordering works, in the words the customer needs. */
const howToOrder: FaqItem = {
  question: 'Do I need an account to order?',
  answer:
    'No. Checkout asks for your name, email and phone number, and nothing else. Your receipt is shown after payment.',
}

const howToOpen: FaqItem = {
  question: 'How do I open a restaurant?',
  answer:
    'Fill in the sign-up form: your name, email, phone and password, then your restaurant name, its web address, and the city and state your kitchen is in. Accept the terms and your account is active straight away. Add your menu and opening hours, then publish.',
}

const whatItCosts: FaqItem = {
  question: 'What does it cost?',
  answer:
    'Customers pay a service fee per order. It is added at checkout and always shown before payment. Restaurants receive the price of their items. Delivery fees are set by each restaurant for its own delivery areas.',
}

const whenToWithdraw: FaqItem = {
  question: 'When can I withdraw my money?',
  answer:
    `Payments settle at 5:00 AM. Money paid Monday to Thursday is available the next morning; money paid Friday to Sunday is available on Monday. The first ${freeWithdrawals} withdrawals each calendar month are free, then ${overageFee} each. The minimum withdrawal is ${minimumWithdrawal}.`,
}

const refunds: FaqItem = {
  question: 'How do refunds work?',
  answer:
    'The restaurant issues the refund from its dashboard and it goes back to the card or account you paid with. The service fee is not refundable, so you get back what the restaurant received.',
}

const lateOrWrong: FaqItem = {
  question: 'What happens if my order is late or wrong?',
  answer:
    'Tell the restaurant. Refunds are issued by the restaurant that took the order, not by FoodBase, so it is their call and their dashboard. A refund goes back to the card or account you paid with.',
}

const dineIn: FaqItem = {
  question: 'Can I order for dine-in?',
  answer:
    'Yes, when the restaurant has set table labels. Choose dine-in at checkout and pick your table, so the food reaches the right one.',
}

const serviceFeeDetail: FaqItem = {
  question: 'How is the service fee worked out?',
  answer:
    'It is a fixed amount that steps up with the size of your order, not a percentage. The table above shows every step, and the amount is added to your order at checkout.',
}

const deliveryFee: FaqItem = {
  question: 'Who sets the delivery fee?',
  answer:
    'Each restaurant sets its own fee for each delivery area it draws. It is added at checkout, before you pay, and a restaurant can set a minimum order or free delivery above a certain amount.',
}

const withdrawalFee: FaqItem = {
  question: 'What does a withdrawal cost?',
  answer: `The first ${freeWithdrawals} withdrawals in a calendar month are free. After that, each one costs ${overageFee}. The minimum withdrawal is ${minimumWithdrawal}, and the money goes to the bank account on your restaurant.`,
}

/** The homepage's six questions. */
export const homeFaq: FaqItem[] = [
  whatItCosts,
  howToOrder,
  dineIn,
  refunds,
  whenToWithdraw,
  howToOpen,
]

/** /for-restaurants: the owner's side of the same product. */
export const restaurantFaq: FaqItem[] = [
  howToOpen,
  whatItCosts,
  whenToWithdraw,
  withdrawalFee,
  refunds,
  lateOrWrong,
]

/** /pricing: money questions only. */
export const pricingFaq: FaqItem[] = [
  serviceFeeDetail,
  deliveryFee,
  whatItCosts,
  whenToWithdraw,
  withdrawalFee,
  refunds,
]
