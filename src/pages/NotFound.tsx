import { Link } from 'react-router';
import { motion, useReducedMotion } from 'framer-motion';
import image from '../assets/404.jpg';

export default function NotFound() {
  const reducedMotion = useReducedMotion();

  return (
    <main className="relative isolate flex min-h-dvh flex-col bg-[#edf0f1] text-gray-900 lg:justify-center dark:bg-[#18191a] dark:text-gray-100">
      <div aria-hidden="true" className="relative h-[min(45svh,26rem)] lg:absolute lg:inset-0 lg:-z-10 lg:h-full">
        <img src={image} alt="" className="size-full object-cover object-[27%_48%] lg:object-center" />
        <div className="absolute inset-x-0 bottom-0 h-16 bg-linear-to-t from-[#edf0f1] to-transparent lg:hidden dark:from-[#18191a]" />
        <div className="absolute inset-0 hidden bg-linear-to-r from-black/10 via-[#18191a]/90 to-[#18191a] dark:lg:block" />
      </div>

      <div className="flex flex-1 items-center justify-center px-5 py-8 sm:px-8 lg:flex-none lg:justify-end lg:px-[5vw] lg:py-12">
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="w-full max-w-xl space-y-4 text-center lg:max-w-[48%] xl:max-w-xl"
        >
          <p className="text-sm font-bold tracking-widest text-[#b92b20] dark:text-[#ff8579]">404 · HESHEL</p>
          <h1 className="text-balance text-4xl font-bold leading-tight sm:text-[2.75rem]">This page is off the menu</h1>
          <p className="mx-auto max-w-[48ch] text-pretty text-lg text-gray-700 dark:text-gray-300">
            We couldn’t find this page. It may have moved, or the link may be incomplete. There’s still plenty of good food in your feed.
          </p>
          <Link to="/" className="mt-3 inline-block rounded-xl bg-[#e02f21] px-6 py-3 text-base font-semibold text-white transition hover:bg-[#c22417]">
            Back to the feed
          </Link>
        </motion.div>
      </div>
    </main>
  );
}
