/**
 * This source file is part of the Apiboost(R) OmniSpec Core.
 *
 * Copyright (c) Apiboost, Inc.
 *
 * SPDX-License-Identifier: Apache-2.0
 *
 * See LICENSE.md and LICENSING.md in the project root for license information.
 */

const preview = {
  parameters: {
    // These stories render the full-page renderer (its own sticky, 100vh-tall
    // sidebar). Storybook's default 'padded' layout wraps the story in a 1rem
    // pad, which offsets that 100vh sidebar down by 1rem so its "Powered by"
    // footer overflows just past the viewport (it snaps flush once you scroll
    // and the sticky sidebar pins to top:0). Fullscreen removes the pad so the
    // preview matches how a host actually mounts the renderer.
    layout: 'fullscreen',
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
  },
}

export default preview
