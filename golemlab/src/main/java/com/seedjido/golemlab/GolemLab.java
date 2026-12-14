package com.seedjido.golemlab;

import net.fabricmc.api.ModInitializer;

public class GolemLab implements ModInitializer {
	@Override
	public void onInitialize() {
		// CI only: apply every mixin now so a wrong target fails the build check
		if (Boolean.getBoolean("golemlab.audit")) org.spongepowered.asm.mixin.MixinEnvironment.getCurrentEnvironment().audit();
	}
}
