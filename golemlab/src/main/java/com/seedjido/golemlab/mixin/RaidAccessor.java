package com.seedjido.golemlab.mixin;

import net.minecraft.world.entity.raid.Raid;

import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Accessor;

@Mixin(Raid.class)
public interface RaidAccessor {
	@Accessor("raidCooldownTicks")
	int golemlab$cooldown();

	@Accessor("numGroups")
	int golemlab$numGroups();
}
